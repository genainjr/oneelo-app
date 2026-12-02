import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const skipE2e = args.has('--skip-e2e');
const skipBuild = args.has('--skip-build');
const skipLint = args.has('--skip-lint');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const steps = [
  { name: 'i18n (pt-BR, pt-PT, en-US)', cmd: npmCmd, args: ['run', 'test:i18n'] },
  { name: 'typecheck global (api + web)', cmd: npmCmd, args: ['run', 'test:typecheck'] },
  ...(!skipLint
    ? [{ name: 'lint dos arquivos alterados', cmd: npmCmd, args: ['run', 'test:lint:changed'] }]
    : []),
  { name: 'testes unitários (api + web)', cmd: npmCmd, args: ['run', 'test:unit'] },
  ...(!skipE2e
    ? [
        { name: 'E2E API (Supertest)', cmd: npmCmd, args: ['run', 'test:e2e:api'] },
        { name: 'Smoke E2E Web (Playwright)', cmd: npmCmd, args: ['run', 'test:e2e:web'] },
      ]
    : []),
  ...(!skipBuild
    ? [
        { name: 'build de produção (api)', cmd: npmCmd, args: ['run', 'build', '-w', 'apps/api'] },
        { name: 'build de produção (web)', cmd: npmCmd, args: ['run', 'build', '-w', 'apps/web'] },
      ]
    : []),
];

const totalStart = Date.now();
for (const step of steps) {
  console.log(`\n=== [test:predeploy] ${step.name} ===`);
  const startedAt = Date.now();
  const res = spawnSync(step.cmd, step.args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
  });
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2);
  if ((res.status ?? 1) !== 0) {
    console.error(`\n[test:predeploy] FALHOU em "${step.name}" (${elapsed}s).`);
    process.exit(res.status ?? 1);
  }
  console.log(`[test:predeploy] OK: ${step.name} (${elapsed}s)`);
}

const totalElapsed = ((Date.now() - totalStart) / 1000).toFixed(2);
console.log(`\n[test:predeploy] SUCESSO TOTAL em ${totalElapsed}s.`);
