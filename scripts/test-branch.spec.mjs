import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildBranchTestPlan, resolveBaseBranch, slugifyBranch } from './test-branch.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const branchMap = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'branch-test-map.json'), 'utf8'),
);

test('resolveBaseBranch prioriza GITHUB_BASE_REF quando definido', () => {
  const base = resolveBaseBranch({
    currentBranch: 'feature/nova-tela',
    githubBaseRef: 'development',
    refExists: (ref) => ref === 'origin/development',
  });
  assert.equal(base, 'origin/development');
});

test('resolveBaseBranch usa origin/main para development e hotfix/*', () => {
  assert.equal(
    resolveBaseBranch({
      currentBranch: 'development',
      githubBaseRef: '',
      refExists: (ref) => ref === 'origin/main',
    }),
    'origin/main',
  );
  assert.equal(
    resolveBaseBranch({
      currentBranch: 'hotfix/corrige-login',
      githubBaseRef: '',
      refExists: (ref) => ref === 'origin/main',
    }),
    'origin/main',
  );
});

test('buildBranchTestPlan mapeia modulos novos (signup, financeiro, website, plan, export)', () => {
  const plan = buildBranchTestPlan({
    currentBranch: 'feature/gtm',
    changedFiles: [
      'apps/api/src/modules/signup/public-signup.service.ts',
      'apps/api/src/modules/financeiro/financeiro.controller.ts',
      'apps/api/src/common/export/xlsx-export.service.ts',
      'apps/web/src/lib/plans-catalog.ts',
    ],
    branchMap,
  });

  assert.equal(plan.runApiTypecheck, true);
  assert.equal(plan.runWebTypecheck, true);
  assert.ok(plan.apiUnitPatterns.includes('signup'));
  assert.ok(plan.apiUnitPatterns.includes('financeiro'));
  assert.ok(plan.apiUnitPatterns.includes('export'));
  assert.ok(plan.apiE2eFiles.includes('test/public-plans-triagem.e2e-spec.ts'));
  assert.ok(plan.apiE2eFiles.includes('test/financeiro.e2e-spec.ts'));
  assert.ok(plan.webUnitFilters.includes('plans-catalog.spec.ts'));
  assert.ok(plan.playwrightTags.includes('@public'));
});

test('buildBranchTestPlan promove regressao completa ao alterar schema.prisma ou estar em main', () => {
  const schemaPlan = buildBranchTestPlan({
    currentBranch: 'feature/novo-campo',
    changedFiles: ['apps/api/prisma/schema.prisma'],
    branchMap,
  });
  assert.equal(schemaPlan.promoteFullRegression, true);
  assert.equal(schemaPlan.coreSharedTouched, true);

  const mainPlan = buildBranchTestPlan({
    currentBranch: 'main',
    changedFiles: ['apps/web/src/lib/csv.ts'],
    branchMap,
  });
  assert.equal(mainPlan.promoteFullRegression, true);
});

test('buildBranchTestPlan descobre specs dedicados em branches/<slug>', () => {
  const slug = slugifyBranch('feature/minha-feature');
  assert.equal(slug, 'minha-feature');

  const plan = buildBranchTestPlan({
    currentBranch: 'feature/minha-feature',
    changedFiles: ['apps/api/src/modules/membros/membros.service.ts'],
    branchMap,
    existingPaths: new Set([
      'apps/api/test/branches/minha-feature/custom.e2e-spec.ts',
      'apps/web/e2e/branches/minha-feature/smoke.e2e.ts',
    ]),
  });

  assert.ok(plan.apiE2eFiles.includes('test/branches/minha-feature/custom.e2e-spec.ts'));
  assert.ok(plan.playwrightTags.includes('@smoke'));
});
