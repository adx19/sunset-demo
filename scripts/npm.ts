// Runs npm without `shell: true` (Node's DEP0190 warns when args are passed to a shell).
// Under `npm run`, npm_execpath is npm's own JS entry, so node runs it directly on every OS;
// otherwise Windows needs cmd.exe for npm.cmd (Node refuses to spawn .cmd files without a shell).
export function npmCommand(args: string[]): [string, string[]] {
  const cli = process.env.npm_execpath;
  if (cli && /\.c?js$/i.test(cli)) return [process.execPath, [cli, ...args]];
  if (process.platform === 'win32') return ['cmd.exe', ['/d', '/s', '/c', 'npm', ...args]];
  return ['npm', args];
}
