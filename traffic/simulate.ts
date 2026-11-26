// SIMULATED TRAFFIC for the checkout_button experiment (demo data, not real users).
// Usage: npm run simulate -- [--n 1500] [--seed 42] [--scenario clean|srm|inconclusive]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Flagsmith } from '@flagsmith/nodejs';

const FEATURE = 'checkout_button';
const here = dirname(fileURLToPath(import.meta.url));
const IDS_FILE = join(here, '.identities.json');

// Real variant keys (UI auto-generated) → expected values. Rates are per enrolled identity.
type Variant = 'control' | 'Variant_1' | 'Variant_2';
const VALUES: Record<Variant, string> = {
  control: 'Checkout',
  Variant_1: 'Buy now - free shipping',
  Variant_2: '1-click buy',
};
type Rates = { purchase: number; refund: number }; // refund = P(refund_request | purchase)
const SCENARIOS: Record<string, Record<Variant, Rates>> = {
  clean: {
    control: { purchase: 0.08, refund: 0.03 },
    Variant_1: { purchase: 0.115, refund: 0.03 },
    Variant_2: { purchase: 0.09, refund: 0.08 },
  },
  srm: {
    control: { purchase: 0.08, refund: 0.03 },
    Variant_1: { purchase: 0.115, refund: 0.03 },
    Variant_2: { purchase: 0.09, refund: 0.08 },
  },
  inconclusive: {
    control: { purchase: 0.08, refund: 0.03 },
    Variant_1: { purchase: 0.082, refund: 0.03 },
    Variant_2: { purchase: 0.081, refund: 0.03 },
  },
};
// srm: this share of Variant_2 identities "bounce" before the flag is evaluated (no exposure).
const SRM_DROP = { variant: 'Variant_2' as Variant, share: 0.3 };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadEnv(): void {
  const file = join(here, '..', '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await fn(items[next++] as T);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: {
      n: { type: 'string', default: '1500' },
      seed: { type: 'string', default: '42' },
      scenario: { type: 'string', default: 'clean' },
    },
  });
  const n = Number(args.n);
  const seed = Number(args.seed);
  const scenario = args.scenario as string;
  const rates = SCENARIOS[scenario];
  if (!rates || !Number.isInteger(n) || n < 1 || !Number.isInteger(seed)) {
    throw new Error('usage: --n <int> --seed <int> --scenario clean|srm|inconclusive');
  }

  loadEnv();
  const environmentKey = process.env.FLAGSMITH_SERVER_KEY;
  if (!environmentKey) {
    throw new Error(
      'FLAGSMITH_SERVER_KEY missing in sunset-demo/.env (Development environment → SDK Keys → server-side key)',
    );
  }
  const apiUrl = process.env.FLAGSMITH_API_URL ?? 'http://localhost:8000/api/v1/';
  const eventsApiUrl = process.env.VITE_FLAGSMITH_EVENTS_URL ?? 'http://localhost:8000/api/';

  console.log(`\n*** SIMULATED TRAFFIC *** scenario=${scenario} n=${n} seed=${seed}\n`);
  const flagsmith = new Flagsmith({
    environmentKey,
    apiUrl,
    enableEvents: true,
    eventProcessorConfig: { eventsApiUrl },
  });

  const rand = mulberry32(seed);
  // Draw all randomness up front so results don't depend on request ordering.
  const users = Array.from({ length: n }, (_, i) => ({
    id: `sim-${scenario}-s${seed}-${String(i).padStart(5, '0')}`,
    drop: rand(),
    buy: rand(),
    refund: rand(),
    total: Math.round((20 + rand() * 100) * 100) / 100,
  }));

  type Row = { enrolled: number; purchases: number; refunds: number; value: string };
  const stats = new Map<string, Row>();
  let notEnrolled = 0;
  let dropped = 0;
  let failed = 0;

  await pool(users, 20, async (u) => {
    try {
      if (scenario === 'srm') {
        const pre = (await flagsmith.getIdentityFlags(u.id)).getFlag(FEATURE) as { variant?: string };
        if (pre.variant === SRM_DROP.variant && u.drop < SRM_DROP.share) {
          dropped++;
          return;
        }
      }
      const flag = await flagsmith.getExperimentFlag(FEATURE, u.id);
      const key = 'variant' in flag ? flag.variant : undefined;
      const enrolled = 'experiment' in flag && flag.experiment?.inExperiment;
      if (!enrolled || !key) {
        notEnrolled++;
        return;
      }
      const row = stats.get(key) ?? { enrolled: 0, purchases: 0, refunds: 0, value: String(flag.value) };
      stats.set(key, row);
      row.enrolled++;
      const r = rates[key as Variant] ?? rates.control;
      if (u.buy < r.purchase) {
        row.purchases++;
        flagsmith.trackEvent('purchase', { identifier: u.id, value: u.total });
        if (u.refund < r.refund) {
          row.refunds++;
          flagsmith.trackEvent('refund_request', { identifier: u.id });
        }
      }
    } catch (err) {
      failed++;
      if (failed <= 3) console.error(`  ${u.id}: ${(err as Error).message}`);
    }
  });

  await flagsmith.close();

  console.log('variant                      enrolled  purchases  conv%   refunds  value');
  for (const [key, row] of [...stats].sort(([a], [b]) => a.localeCompare(b))) {
    const conv = ((row.purchases / row.enrolled) * 100).toFixed(2);
    const warn = key in VALUES && VALUES[key as Variant] !== row.value ? '  (unexpected value!)' : '';
    console.log(
      `${key.padEnd(28)} ${String(row.enrolled).padStart(8)} ${String(row.purchases).padStart(10)} ${conv.padStart(6)} ${String(row.refunds).padStart(9)}  "${row.value}"${warn}`,
    );
  }
  console.log(`not enrolled: ${notEnrolled} · srm-dropped: ${dropped} · failed: ${failed}`);

  // Keep a deduped list of every simulated identity (for cleanup later). Never the b1-check-* ones.
  const prev: string[] = existsSync(IDS_FILE)
    ? (JSON.parse(readFileSync(IDS_FILE, 'utf8')) as { identities: string[] }).identities
    : [];
  const all = [...new Set([...prev, ...users.map((u) => u.id)])].filter((id) => !id.startsWith('b1-check-'));
  writeFileSync(IDS_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), identities: all }, null, 2));
  console.log(`\n${all.length} identities in traffic/.identities.json · SIMULATED TRAFFIC\n`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error((err as Error).message);
  process.exit(1);
});
