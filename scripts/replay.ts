// Puts the whole demo back to "experiment running, ready to ship", locally AND on GitHub:
//   1. `demo:restore --yes`: Flagsmith DB ← pre-ship dump, local code ← `baseline` (reset --hard + clean)
//   2. deletes the cleanup branches (`<tool>/…`) locally and on origin
//   3. force-pushes `main` (= baseline) and the `baseline` tag to origin (--force-with-lease)
//   4. prints the next command (assess)
// DESTRUCTIVE and outward-facing: it first prints exactly what it will overwrite, then asks you to type
// "replay". There is deliberately no --yes. Only this repo's origin is touched (checked below).
// Usage: npm run demo:replay
import { execFileSync, spawnSync } from 'node:child_process';
import { npmCommand } from './npm.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as { name: string };
/** `sunset-demo` → the tool's slug (`sunset`): its cleanup branches are `<slug>/…`. */
const SLUG = pkg.name.replace(/-demo$/, '');
const TAG = 'baseline';

const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (...args: string[]): string | null => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};
const short = (sha: string | null) => (sha ? sha.slice(0, 7) : '(none)');
const lines = (s: string | null) => (s ? s.split('\n').filter(Boolean) : []);

function fail(msg: string): never {
  console.error(`✗ ${msg}\n  Nothing was changed.`);
  process.exit(1);
}

interface Plan {
  originUrl: string;
  localMain: string;
  originMain: string | null;
  baseline: string;
  originTag: string | null;
  droppedLocal: string[];
  droppedOrigin: string[];
  dirty: string[];
  localBranches: string[];
  remoteBranches: { name: string; sha: string }[];
}

function preflight(): Plan {
  const originUrl = tryGit('remote', 'get-url', 'origin') ?? fail('no `origin` remote');
  // Only this demo's GitHub repo, never the tool's own repo or anything else.
  if (!new RegExp(`github\\.com[:/][^/]+/${pkg.name}(\\.git)?$`).test(originUrl))
    fail(`origin is ${originUrl}, not a GitHub repo named ${pkg.name}; refusing to force-push there`);
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (branch !== 'main') fail(`on ${branch}; check out main first`);
  const baseline = tryGit('rev-parse', '--verify', `refs/tags/${TAG}^{commit}`) ?? fail(`no local tag ${TAG}`);
  for (const f of ['scripts/restore.ts', 'scripts/replay.ts'])
    if (spawnSync('git', ['cat-file', '-e', `${TAG}:${f}`], { cwd: repo }).status !== 0)
      fail(`the ${TAG} tag has no ${f}, so resetting to it would delete this script (move the tag first)`);

  console.log(`▶ fetching origin (${originUrl})`);
  git('fetch', '--prune', 'origin');
  const originMain = tryGit('rev-parse', '--verify', 'refs/remotes/origin/main');
  const remoteTagLine = lines(git('ls-remote', '--tags', 'origin', `refs/tags/${TAG}`))[0];
  const originTag = remoteTagLine ? remoteTagLine.split(/\s+/)[0]! : null;
  const remoteBranches = lines(git('ls-remote', '--heads', 'origin', `refs/heads/${SLUG}/*`)).map((l) => {
    const [sha, ref] = l.split(/\s+/);
    return { sha: sha!, name: ref!.replace('refs/heads/', '') };
  });
  return {
    originUrl,
    localMain: git('rev-parse', 'HEAD'),
    originMain,
    baseline,
    originTag,
    droppedLocal: lines(git('log', '--oneline', `${baseline}..HEAD`)),
    droppedOrigin: originMain ? lines(git('log', '--oneline', `${baseline}..${originMain}`)) : [],
    dirty: lines(git('status', '--porcelain')),
    localBranches: lines(git('branch', '--list', `${SLUG}/*`, '--format=%(refname:short)')),
    remoteBranches,
  };
}

function show(p: Plan): void {
  const list = (xs: string[], none = '    (none)') => (xs.length ? xs.map((x) => `    ${x}`) : [none]);
  console.log(
    [
      '',
      'demo:replay will OVERWRITE the following. Read it before typing "replay".',
      '',
      '1. Flagsmith (local docker): the database is restored from the pre-ship dump (npm run demo:restore).',
      '   Everything changed in Flagsmith since the dump (experiments, flags, identities, events) is lost.',
      '',
      `2. Local repo ${repo}`,
      `   main ${short(p.localMain)} → ${TAG} ${short(p.baseline)} (git reset --hard + git clean -fd). Commits dropped from local main:`,
      ...list(p.droppedLocal),
      '   Uncommitted / untracked files that will be lost:',
      ...list(p.dirty),
      `   Local branches deleted (${SLUG}/*):`,
      ...list(p.localBranches),
      '',
      `3. GitHub ${p.originUrl} (force-push, --force-with-lease)`,
      `   main ${short(p.originMain)} → ${short(p.baseline)}. Commits removed from origin/main:`,
      ...list(p.droppedOrigin),
      `   tag ${TAG} ${short(p.originTag)} → ${short(p.baseline)}${p.originTag === p.baseline ? ' (unchanged)' : ''}`,
      `   Remote branches deleted (${SLUG}/*):`,
      ...list(p.remoteBranches.map((b) => `${b.name} ${short(b.sha)}`)),
      '   Merged pull requests stay on GitHub (closed history); nothing else on origin is touched.',
      '',
    ].join('\n'),
  );
}

async function confirm(): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question('Type "replay" to overwrite all of the above: ')).trim() === 'replay';
  } catch {
    return false;
  } finally {
    rl.close();
  }
}

function run(cmd: string, args: string[]): void {
  console.log(`\n▶ ${cmd} ${args.join(' ')}`);
  const [bin, binArgs] = cmd === 'npm' ? npmCommand(args) : [cmd, args];
  const r = spawnSync(bin, binArgs, { cwd: repo, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited with ${r.status}`);
}

async function main(): Promise<void> {
  const p = preflight();
  show(p);
  if (!(await confirm())) {
    console.log(process.stdin.isTTY ? 'Cancelled. Nothing was changed.' : 'Needs an interactive terminal. Nothing was changed.');
    process.exitCode = 1;
    return;
  }

  // 1 + 2a. Flagsmith DB and local code (restore asks nothing more: you just confirmed it above).
  run('npm', ['run', 'demo:restore', '--', '--yes']);
  if (git('rev-parse', 'HEAD') !== p.baseline) throw new Error(`local main is not at ${TAG} after the restore`);

  // 2b. Local cleanup branches.
  for (const b of p.localBranches) run('git', ['branch', '-D', b]);

  // 3. origin: only the refs shown above, each leased on the sha we showed.
  const lease = (ref: string, sha: string | null) => `--force-with-lease=${ref}:${sha ?? ''}`;
  run('git', ['push', lease('refs/heads/main', p.originMain), 'origin', 'HEAD:refs/heads/main']);
  if (p.originTag !== p.baseline)
    run('git', ['push', lease(`refs/tags/${TAG}`, p.originTag), 'origin', `refs/tags/${TAG}:refs/tags/${TAG}`]);
  for (const b of p.remoteBranches)
    run('git', ['push', lease(`refs/heads/${b.name}`, b.sha), 'origin', `:refs/heads/${b.name}`]);
  run('git', ['fetch', '--prune', 'origin']);

  console.log(
    [
      '',
      `✓ Replay ready: Flagsmith restored, main = ${TAG} ${short(p.baseline)} locally and on origin.`,
      `Next (in ../${SLUG}):  npx ${SLUG} assess checkout_button`,
    ].join('\n'),
  );
}

main().catch((err: unknown) => {
  console.error(`✗ ${(err as Error).message}`);
  process.exit(1);
});
