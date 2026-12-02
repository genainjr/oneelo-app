const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const messagesDir = path.join(rootDir, 'apps', 'web', 'messages');
const srcDir = path.join(rootDir, 'apps', 'web', 'src');
const locales = ['pt-BR', 'pt-PT', 'en-US'];

function flattenMessages(obj, prefix = '', out = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      flattenMessages(v, key, out);
    } else {
      out.set(key, String(v ?? ''));
    }
  }
  return out;
}

function extractPlaceholders(value) {
  const matches = new Set();
  for (const m of value.matchAll(/\{([a-zA-Z0-9_]+)\}/g)) {
    matches.add(m[1]);
  }
  return Array.from(matches).sort().join(',');
}

function walkTsFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkTsFiles(full));
    } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const localeMaps = new Map();
for (const locale of locales) {
  const filePath = path.join(messagesDir, `${locale}.json`);
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  localeMaps.set(locale, flattenMessages(parsed));
}

const baseMap = localeMaps.get('pt-BR');
const problems = [];

// 1. Paridade bidirecional de chaves e placeholders entre pt-BR, pt-PT e en-US
for (const locale of ['pt-PT', 'en-US']) {
  const targetMap = localeMaps.get(locale);
  for (const [key, baseVal] of baseMap.entries()) {
    if (!targetMap.has(key)) {
      problems.push(`[${locale}] Chave ausente: ${key}`);
      continue;
    }
    const basePh = extractPlaceholders(baseVal);
    const targetPh = extractPlaceholders(targetMap.get(key));
    if (basePh !== targetPh) {
      problems.push(
        `[${locale}] Placeholders divergentes em "${key}": pt-BR={${basePh}} vs ${locale}={${targetPh}}`,
      );
    }
  }
  for (const key of targetMap.keys()) {
    if (!baseMap.has(key)) {
      problems.push(`[${locale}] Chave extra não presente em pt-BR: ${key}`);
    }
  }
}

// 2. Validação de uso no código vinculando variável -> namespace
const files = walkTsFiles(srcDir);
const bindingRegex =
  /(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?(?:use|get)Translations\(\s*["']([^"']+)["']\s*\)/g;

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const rel = path.relative(srcDir, file).replace(/\\/g, '/');
  const bindings = [];
  for (const match of src.matchAll(bindingRegex)) {
    bindings.push({ varName: match[1], namespace: match[2] });
  }
  if (bindings.length === 0) continue;

  for (const { varName, namespace } of bindings) {
    const callRegex = new RegExp(
      `(?:^|[^a-zA-Z0-9_$.])${escapeRegExp(varName)}\\(\\s*["']([a-zA-Z0-9_.]+)["']`,
      'gm',
    );
    for (const tc of src.matchAll(callRegex)) {
      const key = tc[1];
      const fullKey = `${namespace}.${key}`;
      if (!baseMap.has(fullKey)) {
        problems.push(`  ${rel} [${varName} -> ${namespace}] ${varName}('${key}') -> '${fullKey}'`);
      }
    }
  }
}

if (problems.length === 0) {
  console.log(
    `OK — ${baseMap.size} chaves sincronizadas entre ${locales.join(', ')} e todas as chamadas verificadas sem erros.`,
  );
  process.exit(0);
} else {
  console.error(`PROBLEMAS i18n (${problems.length}):`);
  for (const p of problems) {
    console.error(p);
  }
  process.exit(1);
}
