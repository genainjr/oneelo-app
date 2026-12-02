import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

function defaultRefExists(ref) {
  const res = spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], {
    cwd: rootDir,
    stdio: 'ignore',
  });
  return res.status === 0;
}

export function resolveBaseBranch({
  currentBranch,
  githubBaseRef = process.env.GITHUB_BASE_REF,
  explicitBase = null,
  refExists = defaultRefExists,
}) {
  if (explicitBase) return explicitBase;
  if (githubBaseRef) {
    if (refExists(`origin/${githubBaseRef}`)) return `origin/${githubBaseRef}`;
    return githubBaseRef;
  }

  const normalized = (currentBranch || '').trim();
  const candidates =
    normalized === 'development' || normalized.startsWith('hotfix/') || normalized === 'main'
      ? ['origin/main', 'main', 'origin/development', 'development']
      : ['origin/development', 'development', 'origin/main', 'main'];

  for (const candidate of candidates) {
    if (refExists(candidate)) return candidate;
  }
  return 'HEAD~1';
}

export function slugifyBranch(branchName) {
  return (branchName || '')
    .replace(/^(feature|feat|fix|refactor|perf|hotfix)\//i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

export function buildBranchTestPlan({
  currentBranch,
  changedFiles,
  branchMap,
  existingPaths = new Set(),
}) {
  const normalizedFiles = changedFiles.map((f) => f.replace(/\\/g, '/'));
  const apiUnitPatterns = new Set();
  const apiUnitFiles = new Set();
  const apiE2eFiles = new Set();
  const webUnitFilters = new Set();
  const playwrightTags = new Set();
  const branchSlug = slugifyBranch(currentBranch);

  let runI18n = false;
  let promoteFullRegression =
    currentBranch === 'main' || currentBranch.startsWith('release/');
  let runApiTypecheck = false;
  let runWebTypecheck = false;
  let coreSharedTouched = false;

  for (const file of normalizedFiles) {
    if (file === 'apps/api/prisma/schema.prisma') {
      promoteFullRegression = true;
      coreSharedTouched = true;
    }

    if (file.startsWith('apps/api/')) {
      runApiTypecheck = true;
      if (file.endsWith('.spec.ts') && !file.startsWith('apps/api/test/')) {
        apiUnitFiles.add(file.slice('apps/api/'.length));
      }
      if (file.startsWith('apps/api/test/') && file.endsWith('.e2e-spec.ts')) {
        apiE2eFiles.add(file.slice('apps/api/'.length));
      }

      const modMatch = file.match(/^apps\/api\/src\/modules\/([^/]+)\//);
      if (modMatch && branchMap.apiModules[modMatch[1]]) {
        const entry = branchMap.apiModules[modMatch[1]];
        if (entry.unitPattern) apiUnitPatterns.add(entry.unitPattern);
        for (const e2e of entry.e2eFiles || []) apiE2eFiles.add(e2e);
      }

      const commonMatch = file.match(/^apps\/api\/src\/common\/([^/]+)\//);
      if (commonMatch && branchMap.apiCommon[commonMatch[1]]) {
        const entry = branchMap.apiCommon[commonMatch[1]];
        if (entry.coreShared) coreSharedTouched = true;
        if (entry.unitPattern) {
          for (const pat of entry.unitPattern.split('|')) {
            if (pat) apiUnitPatterns.add(pat);
          }
        }
        for (const e2e of entry.e2eFiles || []) apiE2eFiles.add(e2e);
      }
    }

    if (file.startsWith('apps/web/')) {
      runWebTypecheck = true;
      if (file.endsWith('.spec.ts')) {
        webUnitFilters.add(path.posix.basename(file));
      }
      if (file.startsWith('apps/web/e2e/') && file.endsWith('.e2e.ts')) {
        playwrightTags.add('@smoke');
      }

      for (const area of branchMap.webAreas || []) {
        if (file.startsWith(area.prefix)) {
          if (area.i18n) runI18n = true;
          for (const filter of area.unitFilters || []) webUnitFilters.add(filter);
          for (const tag of area.playwrightTags || []) playwrightTags.add(tag);
        }
      }
    }
  }

  // Descoberta de testes dedicados da branch em branches/<slug>/
  if (branchSlug) {
    for (const p of existingPaths) {
      const norm = p.replace(/\\/g, '/');
      if (
        norm.startsWith(`apps/api/test/branches/${branchSlug}/`) &&
        norm.endsWith('.e2e-spec.ts')
      ) {
        apiE2eFiles.add(norm.slice('apps/api/'.length));
      }
      if (
        norm.startsWith(`apps/web/e2e/branches/${branchSlug}/`) &&
        norm.endsWith('.e2e.ts')
      ) {
        playwrightTags.add('@smoke');
      }
    }
  }

  return {
    currentBranch,
    branchSlug,
    changedFiles: normalizedFiles,
    promoteFullRegression,
    coreSharedTouched,
    runI18n,
    runApiTypecheck,
    runWebTypecheck,
    apiUnitPatterns: Array.from(apiUnitPatterns).sort(),
    apiUnitFiles: Array.from(apiUnitFiles).sort(),
    apiE2eFiles: Array.from(apiE2eFiles).sort(),
    webUnitFilters: Array.from(webUnitFilters).sort(),
    playwrightTags: Array.from(playwrightTags).sort(),
  };
}

function collectBranchDirs(dir, baseDir, out = new Set()) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectBranchDirs(full, baseDir, out);
    } else {
      out.add(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return out;
}

function parseCliArgs(argv) {
  const opts = {
    base: null,
    withE2e: false,
    staged: false,
    dryRun: false,
    ci: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base' && argv[i + 1]) opts.base = argv[++i];
    else if (a === '--with-e2e') opts.withE2e = true;
    else if (a === '--staged') opts.staged = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--ci') opts.ci = true;
  }
  return opts;
}

function runCommand(label, cmd, args, dryRun) {
  console.log(`\n[test:branch] ${label}: ${cmd} ${args.join(' ')}`);
  if (dryRun) return 0;
  const startedAt = Date.now();
  const res = spawnSync(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`[test:branch] Concluído (${elapsed}s): ${label}`);
  return res.status ?? 1;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const branchMap = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'branch-test-map.json'), 'utf8'),
  );
  const currentBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD'])[0] || 'HEAD';
  const baseBranch = resolveBaseBranch({
    currentBranch,
    explicitBase: opts.base,
  });

  const filesSet = new Set();
  if (opts.staged) {
    for (const f of runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMR'])) {
      filesSet.add(f);
    }
  } else {
    for (const f of runGit(['diff', '--name-only', '--diff-filter=ACMR', `${baseBranch}...HEAD`])) {
      filesSet.add(f);
    }
    if (!opts.ci) {
      for (const f of runGit(['diff', '--name-only', '--diff-filter=ACMR'])) {
        filesSet.add(f);
      }
      for (const f of runGit(['ls-files', '--others', '--exclude-standard'])) {
        filesSet.add(f);
      }
    }
  }

  const existingPaths = new Set();
  collectBranchDirs(path.join(rootDir, 'apps', 'api', 'test', 'branches'), rootDir, existingPaths);
  collectBranchDirs(path.join(rootDir, 'apps', 'web', 'e2e', 'branches'), rootDir, existingPaths);

  const plan = buildBranchTestPlan({
    currentBranch,
    changedFiles: Array.from(filesSet),
    branchMap,
    existingPaths,
  });

  console.log('=== [test:branch] Plano de Execução ===');
  console.log(JSON.stringify({ baseBranch, ...plan, changedFilesCount: plan.changedFiles.length }, null, 2));

  const isWin = process.platform === 'win32';
  const npmCmd = isWin ? 'npm.cmd' : 'npm';

  if (plan.promoteFullRegression) {
    console.log('\n[test:branch] Promoção de segurança ativada -> executando test:predeploy.');
    if (opts.dryRun) process.exit(0);
    process.exit(
      runCommand('regressão completa pré-deploy', npmCmd, ['run', 'test:predeploy'], false),
    );
  }

  if (plan.changedFiles.length === 0) {
    console.log('\n[test:branch] Nenhum arquivo alterado detectado contra a base.');
    process.exit(0);
  }

  if (plan.runI18n) {
    const code = runCommand('validação i18n', npmCmd, ['run', 'test:i18n'], opts.dryRun);
    if (code !== 0) process.exit(code);
  }

  if (plan.runApiTypecheck) {
    const code = runCommand('typecheck API', npmCmd, ['run', 'typecheck', '-w', 'apps/api'], opts.dryRun);
    if (code !== 0) process.exit(code);
  }

  if (plan.runWebTypecheck) {
    const code = runCommand('typecheck Web', npmCmd, ['run', 'typecheck', '-w', 'apps/web'], opts.dryRun);
    if (code !== 0) process.exit(code);
  }

  const lintArgs = ['run', 'test:lint:changed'];
  if (opts.staged) lintArgs.push('--', '--staged');
  else if (opts.base) lintArgs.push('--', '--base', opts.base);
  const lintCode = runCommand('lint dos arquivos alterados', npmCmd, lintArgs, opts.dryRun);
  if (lintCode !== 0) process.exit(lintCode);

  if (plan.apiUnitPatterns.length > 0 || plan.apiUnitFiles.length > 0) {
    const jestArgs = plan.coreSharedTouched
      ? ['run', 'test:unit', '-w', 'apps/api']
      : [
          'run',
          'test:unit',
          '-w',
          'apps/api',
          '--',
          ...Array.from(new Set([...plan.apiUnitPatterns, ...plan.apiUnitFiles])),
        ];
    const code = runCommand('unitários API', npmCmd, jestArgs, opts.dryRun);
    if (code !== 0) process.exit(code);
  }

  if (plan.webUnitFilters.length > 0) {
    const code = runCommand(
      'unitários Web',
      npmCmd,
      ['run', 'test:unit', '-w', 'apps/web', '--', ...plan.webUnitFilters],
      opts.dryRun,
    );
    if (code !== 0) process.exit(code);
  }

  if (opts.withE2e && plan.apiE2eFiles.length > 0) {
    const existingE2e = plan.apiE2eFiles.filter((rel) =>
      fs.existsSync(path.join(rootDir, 'apps', 'api', rel)),
    );
    if (existingE2e.length > 0) {
      const code = runCommand(
        'E2E API focado',
        npmCmd,
        ['run', 'test:e2e', '-w', 'apps/api', '--', ...existingE2e],
        opts.dryRun,
      );
      if (code !== 0) process.exit(code);
    }
  }

  if (opts.withE2e && plan.playwrightTags.length > 0) {
    const grepPattern = plan.playwrightTags.join('|');
    const code = runCommand(
      'Smoke E2E Web',
      npmCmd,
      ['run', 'test:e2e', '-w', 'apps/web', '--', '--grep', grepPattern],
      opts.dryRun,
    );
    if (code !== 0) process.exit(code);
  }

  console.log('\n[test:branch] Validação da branch concluída com sucesso.');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
