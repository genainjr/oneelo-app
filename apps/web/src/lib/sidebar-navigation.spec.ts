import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AuthUser } from '@/types';
import {
  buildSidebarGroups,
  getBasicLeadershipFlags,
  isNavHrefActive,
  isNavSectionActive,
  type NavGroupSpec,
  type NavItemSpec,
} from './sidebar-navigation';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'user-1',
    tenantId: 'tenant-1',
    nome: 'Usuário Teste',
    email: 'teste@igreja.org',
    role: 'ADMIN',
    tenant: {
      nome: 'Igreja Teste',
      slug: 'igreja-teste',
      plano: 'PROFISSIONAL',
      limiteMembros: 9999,
      pixEnabled: false,
    },
    membro: null,
    ...overrides,
  };
}

function makeMember(
  ministerios: NonNullable<NonNullable<AuthUser['membro']>['ministerios']> = [],
): NonNullable<AuthUser['membro']> {
  return {
    id: 'member-1',
    nome: 'Membro Teste',
    status: 'ATIVO',
    ministerios,
  };
}

function findGroup(groups: NavGroupSpec[], id: NavGroupSpec['id']) {
  return groups.find((g) => g.id === id);
}

function findItem(group: NavGroupSpec | undefined, href: string): NavItemSpec | undefined {
  return group?.items.find((item) => item.href === href);
}

describe('sidebar-navigation — ADMIN, STAFF e SUPER_ADMIN', () => {
  it('retorna lista vazia quando user é null ou SUPER_ADMIN', () => {
    assert.deepEqual(
      buildSidebarGroups({
        user: null,
        hasMySchedules: false,
        hasSchedulesView: false,
      }),
      [],
    );
    assert.deepEqual(
      buildSidebarGroups({
        user: makeUser({ role: 'SUPER_ADMIN' }),
        hasMySchedules: true,
        hasSchedulesView: true,
      }),
      [],
    );
  });

  it('monta grupos contextuais completos para ADMIN com membro, escalas, financeiro e PIX (sem placeholders)', () => {
    const admin = makeUser({
      role: 'ADMIN',
      financePermission: 'FINANCE_MANAGER',
      tenant: {
        nome: 'CCRV',
        slug: 'ccrv',
        plano: 'PROFISSIONAL',
        limiteMembros: 9999,
        pixEnabled: true,
      },
      membro: makeMember(),
    });

    const groups = buildSidebarGroups({
      user: admin,
      hasMySchedules: true,
      hasSchedulesView: false,
    });

    assert.deepEqual(
      groups.map((g) => ({ id: g.id, labelKey: g.labelKey })),
      [
        { id: 'top', labelKey: undefined },
        { id: 'management', labelKey: 'groupManagement' },
        { id: 'admin', labelKey: 'groupAdmin' },
        { id: 'personal', labelKey: 'groupPersonal' },
      ],
    );

    const management = findGroup(groups, 'management')!;
    assert.deepEqual(
      management.items.map((i) => i.href),
      ['/membros', '/ministerios', '/escalas', '/agenda', '/grupos', '/financeiro', '/documentos'],
    );

    // Ministérios não deve mais conter subitens comingSoon (louvor/infantil/midia)
    const ministerios = findItem(management, '/ministerios')!;
    assert.deepEqual(
      ministerios.children?.map((c) => c.href),
      ['/ministerios', '/ministerios/visualizacao', '/ministerios/exportacao'],
    );

    // Financeiro gestor usa labelKey 'manage' no 1º subitem
    const financeiro = findItem(management, '/financeiro')!;
    assert.equal(financeiro.children?.[0]?.labelKey, 'manage');

    const adminGroup = findGroup(groups, 'admin')!;
    assert.deepEqual(
      adminGroup.items.map((i) => i.href),
      ['/configuracoes/notificacoes', '/configuracoes/site', '/configuracoes/identidade-app', '/configuracoes/assinatura', '/configuracoes'],
    );

    const personal = findGroup(groups, 'personal')!;
    assert.deepEqual(
      personal.items.map((i) => ({ href: i.href, iconKey: i.iconKey })),
      [
        { href: '/personal-panel', iconKey: 'personalPanel' },
        { href: '/minhas-escalas', iconKey: 'schedules' },
        { href: '/minhas-contribuicoes', iconKey: 'contributions' },
      ],
    );

    // Sem /integracoes ou /meu-perfil duplicado na lista
    const allHrefs = groups.flatMap((g) => g.items.map((i) => i.href));
    assert.equal(allHrefs.includes('/grupos'), true);
    assert.equal(allHrefs.includes('/integracoes'), false);
    assert.equal(allHrefs.includes('/meu-perfil'), false);
  });

  it('oculta grupo MEU ESPAÇO para ADMIN sem membro vinculado e permite Financeiro em bootstrap', () => {
    const adminNoMember = makeUser({
      role: 'ADMIN',
      financePermission: null,
      financeCanBootstrap: true,
      membro: null,
    });

    const groups = buildSidebarGroups({
      user: adminNoMember,
      hasMySchedules: true,
      hasSchedulesView: true,
    });

    assert.equal(findGroup(groups, 'personal'), undefined);
    const financeiro = findItem(findGroup(groups, 'management'), '/financeiro');
    assert.ok(financeiro);
    assert.equal(financeiro.children?.[0]?.labelKey, 'manage');
  });

  it('monta grupos corretos para STAFF sem financeiro e com financeiro (Configurações sempre ausente e financeCanBootstrap ignorado)', () => {
    const staffNoFin = makeUser({
      role: 'STAFF',
      financePermission: null,
      financeCanBootstrap: true, // defensivamente ignorado para não-ADMIN
      membro: null,
    });

    const groupsNoFin = buildSidebarGroups({
      user: staffNoFin,
      hasMySchedules: false,
      hasSchedulesView: false,
    });

    assert.equal(findItem(findGroup(groupsNoFin, 'management'), '/financeiro'), undefined);
    assert.deepEqual(
      findGroup(groupsNoFin, 'admin')?.items.map((i) => i.href),
      ['/configuracoes/notificacoes', '/configuracoes/site'],
    );

    const staffViewer = makeUser({
      role: 'STAFF',
      financePermission: 'FINANCE_VIEWER',
      membro: makeMember(),
    });

    const groupsWithFin = buildSidebarGroups({
      user: staffViewer,
      hasMySchedules: false,
      hasSchedulesView: false,
    });

    const finItem = findItem(findGroup(groupsWithFin, 'management'), '/financeiro');
    assert.ok(finItem);
    assert.equal(finItem.children?.[0]?.labelKey, 'overview');
    assert.equal(findItem(findGroup(groupsWithFin, 'admin'), '/configuracoes'), undefined);
    assert.deepEqual(
      findGroup(groupsWithFin, 'personal')?.items.map((i) => i.href),
      ['/personal-panel', '/minhas-contribuicoes'],
    );
  });
});

describe('sidebar-navigation — BASIC (todas as variações)', () => {
  it('BASIC líder/co-líder de ministério com escalas (com e sem financeiro)', () => {
    const basicLeader = makeUser({
      role: 'BASIC',
      financePermission: null,
      membro: makeMember([
        { role: 'LEADER', ministerio: { id: 'm1', nome: 'Louvor', usaEscalas: true } },
      ]),
    });

    const flags = getBasicLeadershipFlags(basicLeader);
    assert.deepEqual(flags, {
      basicHasLeadership: true,
      basicHasScheduleLeadership: true,
      hasActiveMinistry: true,
      basicHasGroupLeadership: false,
      hasActiveGroup: false,
    });

    const groups = buildSidebarGroups({
      user: basicLeader,
      hasMySchedules: true,
      hasSchedulesView: true,
    });

    assert.deepEqual(
      groups.map((g) => ({ id: g.id, labelKey: g.labelKey })),
      [
        { id: 'personal', labelKey: 'groupPersonal' },
        { id: 'management', labelKey: 'groupManagement' },
        { id: 'communication', labelKey: 'groupCommunication' },
      ],
    );

    // Painel Pessoal padronizado com iconKey 'personalPanel'; /minhas-contribuicoes aparece mesmo com pixEnabled=false quando plano permite financeiro
    assert.deepEqual(
      findGroup(groups, 'personal')?.items.map((i) => ({ href: i.href, iconKey: i.iconKey })),
      [
        { href: '/personal-panel', iconKey: 'personalPanel' },
        { href: '/minhas-escalas', iconKey: 'schedules' },
        { href: '/grupos/visualizacao', iconKey: 'groups' },
        { href: '/minhas-contribuicoes', iconKey: 'contributions' },
      ],
    );

    assert.deepEqual(
      findGroup(groups, 'management')?.items.map((i) => i.href),
      ['/membros/visualizacao', '/ministerios', '/escalas', '/agenda'],
    );

    assert.deepEqual(
      findGroup(groups, 'communication')?.items.map((i) => i.href),
      ['/configuracoes/notificacoes'],
    );

    // Mesmo líder acumulando FINANCE_APPROVER inclui Financeiro em GESTÃO
    const leaderWithFin = makeUser({
      ...basicLeader,
      financePermission: 'FINANCE_APPROVER',
    });
    const groupsWithFin = buildSidebarGroups({
      user: leaderWithFin,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    const fin = findItem(findGroup(groupsWithFin, 'management'), '/financeiro');
    assert.ok(fin);
    assert.equal(fin.children?.[0]?.labelKey, 'manage');
  });

  it('BASIC líder apenas de ministério sem escalas (usaEscalas = false): oculta Escalas em GESTÃO e mantém /escalas/visualizacao em MEU ESPAÇO se participar de outro escalado', () => {
    const leaderOnlyNoSchedules = makeUser({
      role: 'BASIC',
      membro: makeMember([
        { role: 'ASSISTANT_LEADER', ministerio: { id: 'm1', nome: 'Intercessão', usaEscalas: false } },
      ]),
    });

    const flagsNoSchedules = getBasicLeadershipFlags(leaderOnlyNoSchedules);
    assert.equal(flagsNoSchedules.basicHasLeadership, true);
    assert.equal(flagsNoSchedules.basicHasScheduleLeadership, false);

    const groupsWithoutOther = buildSidebarGroups({
      user: leaderOnlyNoSchedules,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    assert.deepEqual(
      findGroup(groupsWithoutOther, 'management')?.items.map((i) => i.href),
      ['/membros/visualizacao', '/ministerios', '/agenda'],
    );
    assert.equal(
      findItem(findGroup(groupsWithoutOther, 'personal'), '/escalas/visualizacao'),
      undefined,
    );

    // Quando também serve como voluntário em outro ministério com escalas
    const leaderAlsoVolunteer = makeUser({
      role: 'BASIC',
      membro: makeMember([
        { role: 'LEADER', ministerio: { id: 'm1', nome: 'Intercessão', usaEscalas: false } },
        { role: 'MEMBER', ministerio: { id: 'm2', nome: 'Mídia', usaEscalas: true } },
      ]),
    });

    const groupsWithOther = buildSidebarGroups({
      user: leaderAlsoVolunteer,
      hasMySchedules: true,
      hasSchedulesView: true,
    });

    assert.equal(findItem(findGroup(groupsWithOther, 'management'), '/escalas'), undefined);
    const personalSchedules = findItem(
      findGroup(groupsWithOther, 'personal'),
      '/escalas/visualizacao',
    );
    assert.ok(personalSchedules);
    assert.equal(isNavHrefActive('/escalas/visualizacao', personalSchedules.href), true);
  });

  it('BASIC comum com acesso financeiro separa MEU ESPAÇO x GESTÃO e diferencia FINANCE_VIEWER (overview) vs demais (manage)', () => {
    const basicViewer = makeUser({
      role: 'BASIC',
      financePermission: 'FINANCE_VIEWER',
      membro: makeMember(),
    });

    const viewerGroups = buildSidebarGroups({
      user: basicViewer,
      hasMySchedules: false,
      hasSchedulesView: false,
    });

    assert.deepEqual(
      viewerGroups.map((g) => ({ id: g.id, labelKey: g.labelKey })),
      [
        { id: 'personal', labelKey: 'groupPersonal' },
        { id: 'management', labelKey: 'groupManagement' },
      ],
    );
    assert.equal(findGroup(viewerGroups, 'communication'), undefined);

    const viewerFin = findItem(findGroup(viewerGroups, 'management'), '/financeiro')!;
    assert.equal(viewerFin.children?.[0]?.labelKey, 'overview');
    assert.equal(viewerFin.children?.[0]?.iconKey, 'overview');

    for (const role of ['FINANCE_OPERATOR', 'FINANCE_APPROVER', 'FINANCE_MANAGER'] as const) {
      const groups = buildSidebarGroups({
        user: makeUser({ role: 'BASIC', financePermission: role, membro: makeMember() }),
        hasMySchedules: false,
        hasSchedulesView: false,
      });
      const fin = findItem(findGroup(groups, 'management'), '/financeiro')!;
      assert.equal(fin.children?.[0]?.labelKey, 'manage');
    }
  });

  it('BASIC voluntário, em ministério sem escalas e sem ministério omitem cabeçalho redundante e usam ícone personalPanel', () => {
    const volunteer = makeUser({
      role: 'BASIC',
      tenant: {
        nome: 'CCRV',
        slug: 'ccrv',
        plano: 'BASICO',
        limiteMembros: 200,
        pixEnabled: true,
      },
      membro: makeMember([
        { role: 'MEMBER', ministerio: { id: 'm1', nome: 'Louvor', usaEscalas: true } },
      ]),
    });

    const volGroups = buildSidebarGroups({
      user: volunteer,
      hasMySchedules: true,
      hasSchedulesView: true,
    });

    assert.equal(volGroups.length, 1);
    assert.equal(volGroups[0].id, 'personal');
    assert.equal(volGroups[0].labelKey, undefined);
    assert.deepEqual(
      volGroups[0].items.map((i) => ({ href: i.href, iconKey: i.iconKey })),
      [
        { href: '/personal-panel', iconKey: 'personalPanel' },
        { href: '/minhas-escalas', iconKey: 'schedules' },
        { href: '/escalas/visualizacao', iconKey: 'schedules' },
        { href: '/agenda/visualizacao', iconKey: 'agenda' },
        { href: '/grupos/visualizacao', iconKey: 'groups' },
        { href: '/minhas-contribuicoes', iconKey: 'contributions' },
      ],
    );

    const noMinistry = makeUser({ role: 'BASIC', membro: makeMember([]) });
    const noMinGroups = buildSidebarGroups({
      user: noMinistry,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    assert.equal(noMinGroups.length, 1);
    assert.equal(noMinGroups[0].labelKey, undefined);
    assert.deepEqual(
      noMinGroups[0].items.map((i) => i.href),
      ['/personal-panel', '/agenda/visualizacao', '/grupos/visualizacao', '/minhas-contribuicoes'],
    );
  });
});

describe('sidebar-navigation — Contrato FT-025 (lockedRoutes / lockedByPlan)', () => {
  it('ADMIN recebe link direto com lockedByPlan=true e sem children (com ou sem financePermission/downgrade)', () => {
    const locked = new Set(['/financeiro', '/configuracoes/site']);

    // ADMIN sem financePermission nem bootstrap (plano GRATUITO)
    const adminFree = makeUser({
      role: 'ADMIN',
      financePermission: null,
      financeCanBootstrap: false,
    });
    const freeGroups = buildSidebarGroups({
      user: adminFree,
      hasMySchedules: false,
      hasSchedulesView: false,
      lockedRoutes: locked,
    });

    const finFree = findItem(findGroup(freeGroups, 'management'), '/financeiro')!;
    assert.deepEqual(finFree, {
      href: '/financeiro',
      labelKey: 'finance',
      iconKey: 'finance',
      lockedByPlan: true,
    });
    assert.equal(finFree.children, undefined);

    const siteFree = findItem(findGroup(freeGroups, 'admin'), '/configuracoes/site')!;
    assert.equal(siteFree.lockedByPlan, true);

    // ADMIN com financePermission prévia pós-downgrade: lockedRoutes ainda prevalece!
    const adminDowngraded = makeUser({
      role: 'ADMIN',
      financePermission: 'FINANCE_MANAGER',
      tenant: {
        nome: 'CCRV',
        slug: 'ccrv',
        plano: 'GRATUITO',
        limiteMembros: 50,
        pixEnabled: true,
      },
      membro: makeMember(),
    });
    const downGroups = buildSidebarGroups({
      user: adminDowngraded,
      hasMySchedules: false,
      hasSchedulesView: false,
      lockedRoutes: locked,
    });
    const finDown = findItem(findGroup(downGroups, 'management'), '/financeiro')!;
    assert.equal(finDown.lockedByPlan, true);
    assert.equal(finDown.children, undefined);
    // Contribuições também fica oculta se /financeiro estiver bloqueado no plano
    assert.equal(
      findItem(findGroup(downGroups, 'personal'), '/minhas-contribuicoes'),
      undefined,
    );
  });

  it('STAFF e BASIC têm itens em lockedRoutes completamente omitidos (mesmo com financePermission legada)', () => {
    const locked = new Set(['/financeiro', '/configuracoes/site']);

    const staffDowngraded = makeUser({
      role: 'STAFF',
      financePermission: 'FINANCE_MANAGER',
    });
    const staffGroups = buildSidebarGroups({
      user: staffDowngraded,
      hasMySchedules: false,
      hasSchedulesView: false,
      lockedRoutes: locked,
    });
    assert.equal(findItem(findGroup(staffGroups, 'management'), '/financeiro'), undefined);
    assert.equal(findItem(findGroup(staffGroups, 'admin'), '/configuracoes/site'), undefined);

    const basicDowngraded = makeUser({
      role: 'BASIC',
      financePermission: 'FINANCE_MANAGER',
      membro: makeMember(),
    });
    const basicGroups = buildSidebarGroups({
      user: basicDowngraded,
      hasMySchedules: false,
      hasSchedulesView: false,
      lockedRoutes: locked,
    });
    assert.equal(findGroup(basicGroups, 'management'), undefined);
    assert.equal(basicGroups.length, 1);
    assert.equal(basicGroups[0].labelKey, undefined);
  });
});

describe('sidebar-navigation — isNavHrefActive e isNavSectionActive', () => {
  it('respeita EXACT_ROOTS sem falsos positivos por prefixo em /configuracoes e /financeiro', () => {
    assert.equal(isNavHrefActive('/configuracoes', '/configuracoes'), true);
    assert.equal(isNavHrefActive('/configuracoes/site', '/configuracoes'), false);
    assert.equal(isNavHrefActive('/configuracoes/assinatura', '/configuracoes'), false);
    assert.equal(isNavHrefActive('/configuracoes/assinatura', '/configuracoes/assinatura'), true);
    assert.equal(isNavHrefActive('/configuracoes/notificacoes', '/configuracoes'), false);
    assert.equal(isNavHrefActive('/configuracoes/site', '/configuracoes/site'), true);

    assert.equal(isNavHrefActive('/financeiro', '/financeiro'), true);
    assert.equal(isNavHrefActive('/financeiro/visualizacao', '/financeiro'), false);
    assert.equal(
      isNavHrefActive('/financeiro/visualizacao', '/financeiro/visualizacao'),
      true,
    );
    assert.equal(isNavHrefActive('/escalas/visualizacao/', '/escalas/visualizacao'), true);
  });

  it('calcula isNavSectionActive baseado nos filhos sem falso positivo em links simples', () => {
    const financeItem: NavItemSpec = {
      href: '/financeiro',
      labelKey: 'finance',
      iconKey: 'finance',
      children: [
        { href: '/financeiro', labelKey: 'manage', iconKey: 'manage' },
        { href: '/financeiro/visualizacao', labelKey: 'view', iconKey: 'view' },
        { href: '/financeiro/exportacao', labelKey: 'export', iconKey: 'export' },
      ],
    };

    assert.equal(isNavSectionActive('/financeiro', financeItem), true);
    assert.equal(isNavSectionActive('/financeiro/visualizacao', financeItem), true);
    assert.equal(isNavSectionActive('/membros', financeItem), false);

    const configItem: NavItemSpec = {
      href: '/configuracoes',
      labelKey: 'settings',
      iconKey: 'settings',
    };
    assert.equal(isNavSectionActive('/configuracoes', configItem), true);
    assert.equal(isNavSectionActive('/configuracoes/site', configItem), false);
  });

  it('exibe /grupos/visualizacao para BASIC mesmo sem participação e gestão para líder', () => {
    const basicWithoutGroup = makeUser({
      role: 'BASIC',
      membro: {
        id: 'm-0',
        nome: 'Visitante/Membro',
        status: 'ATIVO',
        grupos: [],
      },
    });
    const noGroupSidebar = buildSidebarGroups({
      user: basicWithoutGroup,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    assert.ok(
      findItem(findGroup(noGroupSidebar, 'personal'), '/grupos/visualizacao'),
    );
    assert.equal(findGroup(noGroupSidebar, 'management'), undefined);

    const basicMember = makeUser({
      role: 'BASIC',
      membro: {
        id: 'm-1',
        nome: 'Membro',
        status: 'ATIVO',
        grupos: [
          {
            grupoId: 'g-1',
            role: 'MEMBER',
            isHost: false,
            grupo: { id: 'g-1', nome: 'Grupo Vida', status: 'ATIVO' },
          },
        ],
      },
    });
    const memberGroups = buildSidebarGroups({
      user: basicMember,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    assert.ok(
      findItem(findGroup(memberGroups, 'personal'), '/grupos/visualizacao'),
    );
    assert.equal(findGroup(memberGroups, 'management'), undefined);

    const basicLeader = makeUser({
      role: 'BASIC',
      membro: {
        id: 'm-2',
        nome: 'Líder',
        status: 'ATIVO',
        grupos: [
          {
            grupoId: 'g-1',
            role: 'LEADER',
            isHost: true,
            grupo: { id: 'g-1', nome: 'Grupo Vida', status: 'ATIVO' },
          },
        ],
      },
    });
    const leaderGroups = buildSidebarGroups({
      user: basicLeader,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    const leaderMgmt = findItem(findGroup(leaderGroups, 'management'), '/grupos');
    assert.ok(leaderMgmt);
    assert.deepEqual(
      leaderMgmt.children?.map((c) => c.href),
      ['/grupos', '/grupos/visualizacao'],
    );

    const basicCoLeader = makeUser({
      role: 'BASIC',
      membro: {
        id: 'm-3',
        nome: 'Co-líder',
        status: 'ATIVO',
        grupos: [
          {
            grupoId: 'g-1',
            role: 'CO_LEADER',
            isHost: false,
            grupo: { id: 'g-1', nome: 'Grupo Vida', status: 'ATIVO' },
          },
        ],
      },
    });
    assert.equal(getBasicLeadershipFlags(basicCoLeader).basicHasGroupLeadership, true);
    const coLeaderGroups = buildSidebarGroups({
      user: basicCoLeader,
      hasMySchedules: false,
      hasSchedulesView: false,
    });
    const coLeaderMgmt = findItem(findGroup(coLeaderGroups, 'management'), '/grupos');
    assert.ok(coLeaderMgmt);
    assert.deepEqual(
      coLeaderMgmt.children?.map((c) => c.href),
      ['/grupos', '/grupos/visualizacao'],
    );
  });

  it('bloqueia /grupos por plano (GRATUITO): exibe cadeado para ADMIN e oculta para BASIC', () => {
    const locked = new Set(['/grupos']);
    const adminGroups = buildSidebarGroups({
      user: makeUser({ role: 'ADMIN' }),
      hasMySchedules: false,
      hasSchedulesView: false,
      lockedRoutes: locked,
    });
    const adminItem = findItem(findGroup(adminGroups, 'management'), '/grupos');
    assert.equal(adminItem?.lockedByPlan, true);

    const basicLeader = makeUser({
      role: 'BASIC',
      membro: {
        id: 'm-2',
        nome: 'Líder',
        status: 'ATIVO',
        grupos: [
          {
            grupoId: 'g-1',
            role: 'LEADER',
            isHost: false,
            grupo: { id: 'g-1', nome: 'Grupo Vida', status: 'ATIVO' },
          },
        ],
      },
    });
    const basicGroups = buildSidebarGroups({
      user: basicLeader,
      hasMySchedules: false,
      hasSchedulesView: false,
      lockedRoutes: locked,
    });
    assert.equal(findItem(findGroup(basicGroups, 'management'), '/grupos'), undefined);
  });
});
