// Restores the demo to its pre-ship state so the close demo can be re-run:
//   1. Flagsmith DB ← ../flagsmith-infra/backups/pre-ship.dump (pg_restore --clean inside flagsmith_postgres)
//   2. Flagsmith API + task processor restarted, waits for /health
//   3. `npm run reset` for the code (git reset --hard baseline && git clean -fd)
// DESTRUCTIVE: everything changed in Flagsmith since the dump is lost. Asks you to type "restore"
// unless --yes is passed. Usage: npm run demo:restore [-- --yes] [--dump <path>] [--skip-code]
import { execFileSync, spawnSync } from 'node:child_process';
import { npmCommand } from './npm.js';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const POSTGRES = process.env.FLAGSMITH_POSTGRES_CONTAINER ?? 'flagsmith_postgres';
const DB = process.env.FLAGSMITH_DB_NAME ?? 'flagsmith';
const DB_USER = process.env.FLAGSMITH_DB_USER ?? 'postgres';
const HEALTH_URL = process.env.FLAGSMITH_HEALTH_URL ?? 'http://localhost:8000/health/liveness/';
const IN_CONTAINER = '/tmp/pre-ship.dump';

const docker = (...args: string[]): string =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function step(msg: string): void {
  console.log(`\n▶ ${msg}`);
}

/** Running containers of the postgres container's compose project (API + task processor; not one-shot ones like migrate-db). */
function flagsmithContainers(): string[] {
  const project = docker('inspect', '-f', '{{ index .Config.Labels "com.docker.compose.project" }}', POSTGRES);
  if (!project) throw new Error(`${POSTGRES} is not part of a docker compose project`);
  const names = docker('ps', '--filter', `label=com.docker.compose.project=${project}`, '--format', '{{.Names}}')
    .split('\n')
    .filter((n) => n && n !== POSTGRES);
  if (!names.length) throw new Error(`no Flagsmith containers found in compose project ${project}`);
  return names;
}

async function waitHealthy(timeoutMs = 120_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      // The API answers {"status": "ok"} once Django is up (/health itself is an HTML page).
      const res = await fetch(HEALTH_URL);
      if (res.ok && ((await res.json()) as { status?: string }).status === 'ok') return;
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Flagsmith not healthy at ${HEALTH_URL} after ${timeoutMs / 1000} s`);
}

async function confirm(dump: string, containers: string[]): Promise<boolean> {
  console.log(
    [
      'This RESTORES the Flagsmith database from:',
      `  ${dump}`,
      `into ${POSTGRES} (database ${DB}), restarts ${containers.join(', ')},`,
      'and resets the demo code to the `baseline` tag (git reset --hard + git clean -fd).',
      'Everything changed in Flagsmith since the dump (experiments, flags, identities, events) is lost.',
    ].join('\n'),
  );
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question('Type "restore" to continue: ')).trim() === 'restore';
  } catch {
    return false;
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: {
      yes: { type: 'boolean', default: false },
      dump: { type: 'string', default: join(repo, '..', 'flagsmith-infra', 'backups', 'pre-ship.dump') },
      'skip-code': { type: 'boolean', default: false },
    },
  });
  const dump = resolve(args.dump as string);
  if (!existsSync(dump)) throw new Error(`dump not found: ${dump}`);
  if (readFileSync(dump).subarray(0, 5).toString() !== 'PGDMP')
    throw new Error(`${dump} is not a pg_dump custom-format file (pg_restore needs one)`);
  if (docker('inspect', '-f', '{{.State.Running}}', POSTGRES) !== 'true')
    throw new Error(`container ${POSTGRES} is not running (docker compose up -d in flagsmith-infra)`);
  const containers = flagsmithContainers();
  // `npm run reset` = git reset --hard baseline: refuse up front if that would delete this script.
  if (!args['skip-code']) {
    const inBaseline = spawnSync('git', ['cat-file', '-e', 'baseline:scripts/restore.ts'], { cwd: repo });
    if (inBaseline.status !== 0)
      throw new Error(
        'the `baseline` tag predates scripts/restore.ts, so `npm run reset` would delete it (and later commits).\n' +
          '  Move the tag to the commit the demo should return to (e.g. `git tag -f baseline <commit>`), or pass --skip-code.\n' +
          '  Nothing was changed.',
      );
  }

  if (!args.yes && !(await confirm(dump, containers))) {
    console.log('Cancelled. Nothing was changed.');
    process.exitCode = 1;
    return;
  }

  step(`stopping ${containers.join(', ')} (drops their DB connections)`);
  docker('stop', ...containers);
  let restoreFailed = false;
  try {
    step(`restoring ${dump} into ${POSTGRES}/${DB}`);
    docker('cp', dump, `${POSTGRES}:${IN_CONTAINER}`);
    // --clean --if-exists drops each object before recreating it; --no-owner keeps the restore portable.
    const r = spawnSync(
      'docker',
      ['exec', POSTGRES, 'pg_restore', '--clean', '--if-exists', '--no-owner', '-U', DB_USER, '-d', DB, IN_CONTAINER],
      { encoding: 'utf8' },
    );
    if (r.stderr.trim()) console.log(r.stderr.trim().split('\n').slice(-10).join('\n'));
    if (r.status !== 0) {
      restoreFailed = true;
      console.error(`pg_restore exited with ${r.status} (see the messages above).`);
    }
    docker('exec', POSTGRES, 'rm', '-f', IN_CONTAINER);
  } finally {
    step(`starting ${containers.join(', ')}`);
    docker('start', ...containers);
  }
  step(`waiting for ${HEALTH_URL}`);
  await waitHealthy();
  console.log('✓ Flagsmith is back');
  if (restoreFailed) throw new Error('pg_restore reported errors: check the Flagsmith UI before demoing');

  if (!args['skip-code']) {
    step('resetting the demo code (npm run reset)');
    const [cmd, cmdArgs] = npmCommand(['run', 'reset']);
    const r = spawnSync(cmd, cmdArgs, { cwd: repo, stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`npm run reset exited with ${r.status}`);
  }
  console.log('\n✓ Demo restored to the pre-ship state. Clear the browser profile (or use a fresh one) before the demo.');
}

main().catch((err: unknown) => {
  console.error(`✗ ${(err as Error).message}`);
  process.exit(1);
});
