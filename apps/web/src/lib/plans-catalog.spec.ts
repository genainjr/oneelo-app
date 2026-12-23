import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_CATALOG,
  PLAN_COMPARISON_SECTIONS,
  PLAN_LABELS,
  buildCommercialWhatsappUrl,
  buildSignupUrl,
  getDefaultPlanCapabilities,
  getPlanLabel,
  normalizeSignupCycleParam,
  normalizeSignupPlanParam,
} from './plans-catalog';

describe('plans-catalog (FT-025 + FT-027)', () => {
  it('mapeia BASICO para Essencial e preserva nomes comerciais oficiais', () => {
    assert.equal(PLAN_LABELS.GRATUITO, 'Gratuito');
    assert.equal(PLAN_LABELS.BASICO, 'Essencial');
    assert.equal(PLAN_LABELS.PROFISSIONAL, 'Profissional');
    assert.equal(getPlanLabel('BASICO'), 'Essencial');
    assert.equal(getPlanLabel(undefined), 'Gratuito');
  });

  it('mantem tabela oficial de precos Mensal e Anual e destaque no Profissional', () => {
    assert.equal(PLAN_CATALOG.length, 3);
    const [free, essential, pro] = PLAN_CATALOG;
    assert.equal(free.monthlyPrice, 0);
    assert.equal(essential.monthlyPrice, 89);
    assert.equal(essential.annualMonthlyPrice, 74);
    assert.equal(essential.annualTotalPrice, 888);
    assert.equal(pro.monthlyPrice, 149);
    assert.equal(pro.annualMonthlyPrice, 124);
    assert.equal(pro.annualTotalPrice, 1488);
    assert.equal(pro.highlighted, true);
  });

  it('reflete capacidades corretas por plano (logo e exportacao PDF/PNG liberados no GRATUITO)', () => {
    const free = getDefaultPlanCapabilities('GRATUITO');
    assert.equal(free.maxActiveMembers, 50);
    assert.equal(free.maxAdminStaffUsers, 2);
    assert.equal(free.maxActiveMinistries, 3);
    assert.equal(free.customLogo, true);
    assert.equal(free.scheduleAgendaExportPdfPng, true);
    assert.equal(free.financeiro, false);
    assert.equal(free.documentCenter, false);
    assert.equal(free.siteInstitucional, false);
    assert.equal(free.gruposCrescimento, false);
    assert.equal(free.eventRegistrationInternal, false);
    assert.equal(free.eventRegistrationPublic, false);

    const essential = getDefaultPlanCapabilities('BASICO');
    assert.equal(essential.maxActiveMembers, 200);
    assert.equal(essential.maxAdminStaffUsers, 10);
    assert.equal(essential.maxActiveMinistries, null);
    assert.equal(essential.financeiro, true);
    assert.equal(essential.gruposCrescimento, true);
    assert.equal(essential.eventRegistrationInternal, true);
    assert.equal(essential.eventRegistrationPublic, false);
    assert.equal(essential.memberCardIndividual, true);
    assert.equal(essential.memberCardBatchA4, false);
    assert.equal(essential.customDomain, false);

    const pro = getDefaultPlanCapabilities('PROFISSIONAL');
    assert.equal(pro.maxActiveMembers, null);
    assert.equal(pro.customDomain, true);
    assert.equal(pro.customHexTheme, true);
    assert.equal(pro.memberCardBatchA4, true);
    assert.equal(pro.gruposCrescimento, true);
    assert.equal(pro.eventRegistrationInternal, true);
    assert.equal(pro.eventRegistrationPublic, true);
  });

  it('sinaliza itens de roadmap explicitamente com comingSoon na matriz comparativa', () => {
    const allRows = PLAN_COMPARISON_SECTIONS.flatMap((s) => s.rows);
    const comingSoonRows = allRows.filter((r) => r.comingSoon);
    assert.ok(comingSoonRows.length >= 2);
    assert.ok(comingSoonRows.some((r) => r.feature.includes('OFX')));
    assert.equal(
      comingSoonRows.some((r) => r.feature.includes('Excel')),
      false,
    );
    const excelRow = allRows.find((r) => r.feature.includes('Excel'));
    assert.ok(excelRow);
    assert.equal(excelRow.values.BASICO.included, true);
    assert.equal(excelRow.values.BASICO.label, 'Incluso');

    const gruposRow = allRows.find((r) => r.feature.includes('Grupos de Crescimento'));
    assert.ok(gruposRow);
    assert.equal(Boolean(gruposRow.comingSoon), false);
    assert.equal(gruposRow.values.BASICO.included, true);
    assert.equal(gruposRow.values.GRATUITO.included, false);
  });

  it('monta URL de WhatsApp comercial interpolando plano, ciclo e igreja', () => {
    const url = buildCommercialWhatsappUrl({
      whatsapp: '+55 (11) 99999-8888',
      template: 'Olá! Plano {plano} ({ciclo}) para {igreja} na One Elo.',
      plano: 'BASICO',
      ciclo: 'ANUAL',
      igreja: 'Igreja Esperança',
    });

    assert.ok(url?.startsWith('https://wa.me/5511999998888?text='));
    const decoded = decodeURIComponent(url!.split('?text=')[1]);
    assert.equal(decoded, 'Olá! Plano Essencial (Anual) para Igreja Esperança na One Elo.');

    assert.equal(buildCommercialWhatsappUrl({ whatsapp: null }), null);
    assert.equal(buildCommercialWhatsappUrl({ whatsapp: '123' }), null);
  });

  it('normaliza query params e monta URLs de /comecar para cada plano e ciclo (IMP-024)', () => {
    assert.equal(normalizeSignupPlanParam('PRO'), 'PROFISSIONAL');
    assert.equal(normalizeSignupPlanParam('PROFISSIONAL'), 'PROFISSIONAL');
    assert.equal(normalizeSignupPlanParam('basico'), 'BASICO');
    assert.equal(normalizeSignupPlanParam('essencial'), 'BASICO');
    assert.equal(normalizeSignupPlanParam('desconhecido'), 'GRATUITO');
    assert.equal(normalizeSignupPlanParam(undefined), 'GRATUITO');

    assert.equal(normalizeSignupCycleParam('anual'), 'ANUAL');
    assert.equal(normalizeSignupCycleParam('MENSAL'), 'MENSAL');
    assert.equal(normalizeSignupCycleParam(undefined), 'MENSAL');

    assert.equal(buildSignupUrl('GRATUITO', 'ANUAL'), '/comecar');
    assert.equal(
      buildSignupUrl('BASICO', 'MENSAL'),
      '/comecar?plano=BASICO&ciclo=MENSAL',
    );
    assert.equal(
      buildSignupUrl('PROFISSIONAL', 'ANUAL'),
      '/comecar?plano=PRO&ciclo=ANUAL',
    );
  });
});
