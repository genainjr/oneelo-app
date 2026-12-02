import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const webDir = path.join(rootDir, 'apps', 'web');
const webSrcDir = path.join(webDir, 'src');

function findSpecFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findSpecFiles(fullPath));
    } else if (entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

const filters = process.argv.slice(2).filter((arg) => arg !== '--');
let specFiles = findSpecFiles(webSrcDir);

if (filters.length > 0) {
  specFiles = specFiles.filter((file) => {
    const normalized = file.replace(/\\/g, '/');
    return filters.some((filter) => normalized.includes(filter.replace(/\\/g, '/')));
  });
}

if (specFiles.length === 0) {
  console.log('Nenhum arquivo *.spec.ts de apps/web corresponde ao filtro informado.');
  process.exit(0);
}

const isWin = process.platform === 'win32';
const tsxCandidates = [
  path.join(rootDir, 'node_modules', '.bin', isWin ? 'tsx.cmd' : 'tsx'),
  path.join(webDir, 'node_modules', '.bin', isWin ? 'tsx.cmd' : 'tsx'),
];
const tsxBin = tsxCandidates.find((candidate) => fs.existsSync(candidate)) || (isWin ? 'tsx.cmd' : 'tsx');

const relativeFiles = specFiles.map((file) => path.relative(rootDir, file));
const result = spawnSync(tsxBin, ['--test', ...relativeFiles], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: isWin,
});

process.exit(result.status ?? 1);
