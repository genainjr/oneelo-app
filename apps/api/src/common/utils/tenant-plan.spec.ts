import { ForbiddenException } from '@nestjs/common';
import { Plano } from '@prisma/client';
import {
  canAddMember,
  canAddMembersCount,
  canUseCustomDomain,
  DEFAULT_UNLIMITED_STORED_LIMIT,
  getDefaultStoredMemberLimit,
  getEffectiveMemberLimit,
  getMinimumPlanForFeature,
  getPlanCapabilities,
  getPlanLabel,
  isUnlimitedMembers,
  PLAN_LABELS,
  throwPlanFeatureRestricted,
  throwPlanLimitReached,
} from './tenant-plan';

describe('tenant-plan utils', () => {
  describe('PLAN_LABELS e getPlanLabel', () => {
    it('mapeia BASICO para o nome comercial Essencial', () => {
      expect(PLAN_LABELS).toEqual({
        GRATUITO: 'Gratuito',
        BASICO: 'Essencial',
        PROFISSIONAL: 'Profissional',
      });
      expect(getPlanLabel(Plano.GRATUITO)).toBe('Gratuito');
      expect(getPlanLabel(Plano.BASICO)).toBe('Essencial');
      expect(getPlanLabel(Plano.PROFISSIONAL)).toBe('Profissional');
    });
  });

  describe('getPlanCapabilities', () => {
    it('retorna matriz exata para GRATUITO (logo e PDF/PNG liberados; financeiro/site/documentos bloqueados)', () => {
      expect(getPlanCapabilities(Plano.GRATUITO)).toEqual({
        maxActiveMembers: 50,
        maxAdminStaffUsers: 2,
        maxActiveMinistries: 3,
        customLogo: true,
        scheduleAgendaExportPdfPng: true,
        curatedThemePalettes: false,
        customHexTheme: false,
        exportXlsx: false,
        financeiro: false,
        contribuicoesPix: false,
        siteInstitucional: false,
        customDomain: false,
        memberImportSpreadsheet: false,
        memberCardIndividual: false,
        memberCardBatchA4: false,
        documentCenter: false,
        gruposCrescimento: false,
        eventRegistrationInternal: false,
        eventRegistrationPublic: false,
      });
    });

    it('retorna matriz exata para BASICO (Essencial)', () => {
      expect(getPlanCapabilities(Plano.BASICO)).toEqual({
        maxActiveMembers: 200,
        maxAdminStaffUsers: 10,
        maxActiveMinistries: null,
        customLogo: true,
        scheduleAgendaExportPdfPng: true,
        curatedThemePalettes: true,
        customHexTheme: false,
        exportXlsx: true,
        financeiro: true,
        contribuicoesPix: true,
        siteInstitucional: true,
        customDomain: false,
        memberImportSpreadsheet: true,
        memberCardIndividual: true,
        memberCardBatchA4: false,
        documentCenter: true,
        gruposCrescimento: true,
        eventRegistrationInternal: true,
        eventRegistrationPublic: false,
      });
    });

    it('retorna matriz completa e ilimitada para PROFISSIONAL', () => {
      expect(getPlanCapabilities(Plano.PROFISSIONAL, 50)).toEqual({
        maxActiveMembers: null,
        maxAdminStaffUsers: null,
        maxActiveMinistries: null,
        customLogo: true,
        scheduleAgendaExportPdfPng: true,
        curatedThemePalettes: true,
        customHexTheme: true,
        exportXlsx: true,
        financeiro: true,
        contribuicoesPix: true,
        siteInstitucional: true,
        customDomain: true,
        memberImportSpreadsheet: true,
        memberCardIndividual: true,
        memberCardBatchA4: true,
        documentCenter: true,
        gruposCrescimento: true,
        eventRegistrationInternal: true,
        eventRegistrationPublic: true,
      });
    });

    it('respeita override contratual de limiteMembros em GRATUITO e BASICO', () => {
      expect(getPlanCapabilities(Plano.GRATUITO, 80).maxActiveMembers).toBe(80);
      expect(getPlanCapabilities(Plano.BASICO, 350).maxActiveMembers).toBe(350);
    });
  });

  describe('getMinimumPlanForFeature', () => {
    it('identifica o plano mínimo correto por feature', () => {
      expect(getMinimumPlanForFeature('customLogo')).toBe(Plano.GRATUITO);
      expect(getMinimumPlanForFeature('scheduleAgendaExportPdfPng')).toBe(Plano.GRATUITO);
      expect(getMinimumPlanForFeature('financeiro')).toBe(Plano.BASICO);
      expect(getMinimumPlanForFeature('gruposCrescimento')).toBe(Plano.BASICO);
      expect(getMinimumPlanForFeature('eventRegistrationInternal')).toBe(Plano.BASICO);
      expect(getMinimumPlanForFeature('eventRegistrationPublic')).toBe(Plano.PROFISSIONAL);
      expect(getMinimumPlanForFeature('documentCenter')).toBe(Plano.BASICO);
      expect(getMinimumPlanForFeature('memberCardIndividual')).toBe(Plano.BASICO);
      expect(getMinimumPlanForFeature('customHexTheme')).toBe(Plano.PROFISSIONAL);
      expect(getMinimumPlanForFeature('customDomain')).toBe(Plano.PROFISSIONAL);
      expect(getMinimumPlanForFeature('memberCardBatchA4')).toBe(Plano.PROFISSIONAL);
    });
  });

  describe('throwPlanFeatureRestricted e throwPlanLimitReached', () => {
    it('lança ForbiddenException 403 com payload estruturado PLAN_FEATURE_RESTRICTED', () => {
      try {
        throwPlanFeatureRestricted('financeiro');
        fail('Deveria lançar ForbiddenException');
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenException);
        const response = (err as ForbiddenException).getResponse() as Record<string, unknown>;
        expect(response.code).toBe('PLAN_FEATURE_RESTRICTED');
        expect(response.feature).toBe('financeiro');
        expect(response.requiredPlan).toBe(Plano.BASICO);
        expect(String(response.message)).toContain('Essencial');
      }
    });

    it('lança ForbiddenException 403 com payload estruturado PLAN_LIMIT_REACHED e rótulo Essencial', () => {
      try {
        throwPlanLimitReached({
          limit: 'maxActiveMembers',
          current: 200,
          max: 200,
          currentPlan: Plano.BASICO,
        });
        fail('Deveria lançar ForbiddenException');
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenException);
        const response = (err as ForbiddenException).getResponse() as Record<string, unknown>;
        expect(response.code).toBe('PLAN_LIMIT_REACHED');
        expect(response.limit).toBe('maxActiveMembers');
        expect(response.current).toBe(200);
        expect(response.max).toBe(200);
        expect(response.requiredPlan).toBe(Plano.PROFISSIONAL);
        expect(String(response.message)).toContain('Essencial');
        expect(String(response.message)).not.toContain('BASICO');
      }
    });
  });

  describe('canUseCustomDomain', () => {
    it('deve permitir domínio próprio apenas para o plano PROFISSIONAL', () => {
      expect(canUseCustomDomain(Plano.PROFISSIONAL)).toBe(true);
      expect(canUseCustomDomain(Plano.BASICO)).toBe(false);
      expect(canUseCustomDomain(Plano.GRATUITO)).toBe(false);
    });
  });

  describe('getDefaultStoredMemberLimit', () => {
    it('deve retornar 50 para GRATUITO', () => {
      expect(getDefaultStoredMemberLimit(Plano.GRATUITO)).toBe(50);
    });

    it('deve retornar 200 para BASICO', () => {
      expect(getDefaultStoredMemberLimit(Plano.BASICO)).toBe(200);
    });

    it('deve retornar 999999 para PROFISSIONAL', () => {
      expect(getDefaultStoredMemberLimit(Plano.PROFISSIONAL)).toBe(DEFAULT_UNLIMITED_STORED_LIMIT);
    });
  });

  describe('isUnlimitedMembers', () => {
    it('deve retornar true apenas para PROFISSIONAL', () => {
      expect(isUnlimitedMembers(Plano.PROFISSIONAL)).toBe(true);
      expect(isUnlimitedMembers(Plano.BASICO)).toBe(false);
      expect(isUnlimitedMembers(Plano.GRATUITO)).toBe(false);
    });
  });

  describe('getEffectiveMemberLimit', () => {
    it('deve retornar null para PROFISSIONAL mesmo com limiteMembros numerico legado no banco', () => {
      expect(getEffectiveMemberLimit({ plano: Plano.PROFISSIONAL, limiteMembros: 50 })).toBeNull();
      expect(getEffectiveMemberLimit({ plano: Plano.PROFISSIONAL, limiteMembros: 200 })).toBeNull();
      expect(getEffectiveMemberLimit({ plano: Plano.PROFISSIONAL, limiteMembros: null })).toBeNull();
      expect(getEffectiveMemberLimit({ plano: Plano.PROFISSIONAL })).toBeNull();
    });

    it('deve retornar o limite padrão para GRATUITO (50) e respeitar override maior', () => {
      expect(getEffectiveMemberLimit({ plano: Plano.GRATUITO, limiteMembros: 50 })).toBe(50);
      expect(getEffectiveMemberLimit({ plano: Plano.GRATUITO, limiteMembros: null })).toBe(50);
      expect(getEffectiveMemberLimit({ plano: Plano.GRATUITO, limiteMembros: 80 })).toBe(80);
    });

    it('deve retornar o limite padrão para BASICO (200) e respeitar override maior', () => {
      expect(getEffectiveMemberLimit({ plano: Plano.BASICO, limiteMembros: 50 })).toBe(200);
      expect(getEffectiveMemberLimit({ plano: Plano.BASICO, limiteMembros: 350 })).toBe(350);
    });
  });

  describe('canAddMember e canAddMembersCount', () => {
    it('permite atingir exatamente o teto em lote (sem off-by-one) e bloqueia ao exceder', () => {
      const tenant = { plano: Plano.BASICO, limiteMembros: 200 };
      expect(canAddMembersCount(tenant, 190, 10)).toBe(true);
      expect(canAddMembersCount(tenant, 190, 11)).toBe(false);
      expect(canAddMembersCount({ plano: Plano.PROFISSIONAL }, 5000, 1000)).toBe(true);
      expect(canAddMember({ plano: Plano.GRATUITO }, 49)).toBe(true);
      expect(canAddMember({ plano: Plano.GRATUITO }, 50)).toBe(false);
    });
  });
});
