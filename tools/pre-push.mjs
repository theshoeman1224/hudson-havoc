/**
 * Checks the commits that are about to be pushed; called by .githooks/pre-push.
 *
 * It checks a clean copy of the commit, as CI does. So a file that was never committed is noticed,
 * and work can go on in the meantime.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Changes to these cannot break a browser test. */
const WITHOUT_BROWSERS = [
  /\.md$/,
  /^(docs|android|ios|\.github|\.githooks|assets\/licenses)\//,
  /^tests\/(unit|integration)\//,
  /^tools\/(world-generator\/|[^/]+\.(mjs|py|sh)$)/,
];
/** Packages write here, so the copy needs its own. */
const OWN_MODULES_FOLDERS = ['.cache', '.vite', '.vite-temp', '.vitest'];

// Git points these at this repository, which would mislead commands in the copy.
for (const name of Object.keys(process.env)) {
  if (name.startsWith('GIT_')) delete process.env[name];
}

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** The changed files, or undefined if that is unknown. */
function changedFiles(sha, remoteSha) {
  for (const base of [() => remoteSha, () => git('merge-base', 'origin/main', sha)]) {
    try {
      return git('diff', '--name-only', base(), sha).split('\n').filter(Boolean);
    } catch {
      // A new branch has no remote commit, and a foreign one may not be here.
    }
  }
  return undefined;
}

function check(folder, sha, needsBrowsers) {
  git('worktree', 'add', '--detach', folder, sha);
  const modules = join(process.cwd(), 'node_modules');
  mkdirSync(join(folder, 'node_modules'));
  for (const name of readdirSync(modules)) {
    if (!OWN_MODULES_FOLDERS.includes(name)) {
      symlinkSync(join(modules, name), join(folder, 'node_modules', name));
    }
  }
  return new Promise((resolve) => {
    const args = [join(import.meta.dirname, 'check.mjs')];
    if (!needsBrowsers) args.push('--fast');
    const child = spawn(process.execPath, args, {
      cwd: folder,
      stdio: ['ignore', 'inherit', 'inherit'],
      // Not the usual port, so that other browser tests can run at the same time.
      env: { ...process.env, E2E_PORT: '4198' },
    });
    child.on('close', (code) => {
      resolve(code === 0);
    });
  });
}

// Ctrl+C also reaches the checks. This waits for them to end, and then cleans up.
process.on('SIGINT', () => {});

const shas = new Map();
for (const line of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
  const [, sha, remoteRef, remoteSha] = line.split(' ');
  const isDeletion = /^0+$/.test(sha);
  if (isDeletion || !remoteRef.startsWith('refs/heads/')) continue;
  const files = changedFiles(sha, remoteSha);
  const needsBrowsers =
    !files || files.some((file) => !WITHOUT_BROWSERS.some((pattern) => pattern.test(file)));
  shas.set(sha, needsBrowsers || shas.get(sha) === true);
}

for (const [sha, needsBrowsers] of shas) {
  console.log(`Checking ${sha.slice(0, 7)} ${needsBrowsers ? 'with' : 'without'} browsers`);
  const parent = mkdtempSync(join(tmpdir(), 'hudson-push-'));
  const folder = join(parent, 'copy');
  let passed;
  try {
    passed = await check(folder, sha, needsBrowsers);
  } finally {
    rmSync(parent, { recursive: true, force: true });
    git('worktree', 'prune');
  }
  if (!passed) {
    console.log('\nNot pushed. Fix the problem above, or skip the checks with --no-verify.');
    process.exit(1);
  }
}
