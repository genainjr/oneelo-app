import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function runGit(args) {
  const res = spawnSync('git', args, { cwd: rootDir, encoding: 'utf8' });
  if (res.status !== 0) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function refExists(ref) {
  const res = spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], {
    cwd: rootDir,
    stdio: 'ignore',
  });
  return res.status === 0;
}

function parseArgs(argv) {
  const opts = { base: null, staged: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base' && argv[i + 1]) {
      opts.base = argv[++i];
    } else if (argv[i] === '--staged') {
      opts.staged = true;
    }
  }
  return opts;
}

function resolveDefaultBase() {
  const ghBase = process.env.GITHUB_BASE_REF;
  if (ghBase) {
    if (refExists(`origin/${ghBase}`)) return `origin/${ghBase}`;
    if (refExists(ghBase)) return ghBase;
  }
  const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD'])[0] || 'HEAD';
  if (branch === 'development' || branch === 'main') {
    if (refExists('HEAD~1')) return 'HEAD~1';
  }
  for (const candidate of ['origin/development', 'development', 'origin/main', 'main']) {
    if (refExists(candidate)) return candidate;
  }
  return refExists('HEAD~1') ? 'HEAD~1' : 'HEAD';
}

const opts = parseArgs(process.argv.slice(2));
const filesSet = new Set();

if (opts.staged) {
  for (const f of runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMR'])) {
    filesSet.add(f);
  }
} else {
  const baseRef = opts.base || resolveDefaultBase();
  for (const f of runGit(['diff', '--name-only', '--diff-filter=ACMR', `${baseRef}...HEAD`])) {
    filesSet.add(f);
  }
  for (const f of runGit(['diff', '--name-only', '--diff-filter=ACMR'])) {
    filesSet.add(f);
  }
  for (const f of runGit(['ls-files', '--others', '--exclude-standard'])) {
    filesSet.add(f);
  }
}

const changedTsFiles = Array.from(filesSet)
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => /\.(ts|tsx)$/.test(f) && fs.existsSync(path.join(rootDir, f)));

const apiFiles = changedTsFiles
  .filter((f) => f.startsWith('apps/api/'))
  .map((f) => f.slice('apps/api/'.length));
const webFiles = changedTsFiles
  .filter((f) => f.startsWith('apps/web/'))
  .map((f) => f.slice('apps/web/'.length));

if (apiFiles.length === 0 && webFiles.length === 0) {
  console.log('lint:changed — nenhum arquivo .ts/.tsx alterado para validar.');
  process.exit(0);
}

const isWin = process.platform === 'win32';
const eslintCmd = isWin ? 'npx.cmd' : 'npx';

function runEslint(workspaceSubdir, files) {
  if (files.length === 0) return 0;
  console.log(`\n[lint:changed] Validando ${files.length} arquivo(s) em ${workspaceSubdir}...`);
  const extraRules =
    workspaceSubdir === 'apps/api' ? ['--rule', 'prettier/prettier:off'] : [];
  const res = spawnSync(eslintCmd, ['eslint', ...extraRules, ...files], {
    cwd: path.join(rootDir, workspaceSubdir),
    stdio: 'inherit',
    shell: isWin,
  });
  return res.status ?? 1;
}

const apiStatus = runEslint('apps/api', apiFiles);
if (apiStatus !== 0) process.exit(apiStatus);

const webStatus = runEslint('apps/web', webFiles);
process.exit(webStatus);
