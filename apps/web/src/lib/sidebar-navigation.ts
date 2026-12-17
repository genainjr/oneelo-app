import type { AuthUser, Role } from '@/types';

export type NavIconKey =
  | 'dashboard'
  | 'personalPanel'
  | 'members'
  | 'ministries'
  | 'groups'
  | 'schedules'
  | 'agenda'
  | 'documents'
  | 'finance'
  | 'notifications'
  | 'website'
  | 'identityApp'
  | 'subscription'
  | 'settings'
  | 'contributions'
  | 'manage'
  | 'overview'
  | 'view'
  | 'export';

export type NavLabelKey =
  | 'dashboard'
  | 'personalPanel'
  | 'members'
  | 'membersView'
  | 'ministries'
  | 'groups'
  | 'schedules'
  | 'mySchedules'
  | 'agenda'
  | 'documents'
  | 'finance'
  | 'notifications'
  | 'website'
  | 'identityApp'
  | 'subscription'
  | 'settings'
  | 'contributions'
  | 'manage'
  | 'overview'
  | 'view'
  | 'export';

export type NavGroupLabelKey =
  | 'groupManagement'
  | 'groupAdmin'
  | 'groupCommunication'
  | 'groupPersonal';

export type NavGroupId =
  | 'top'
  | 'management'
  | 'admin'
  | 'communication'
  | 'personal';

export interface NavChildSpec {
  href: string;
  labelKey: NavLabelKey;
  iconKey: NavIconKey;
}

export interface NavItemSpec {
  href: string;
  labelKey: NavLabelKey;
  iconKey: NavIconKey;
  children?: NavChildSpec[];
  lockedByPlan?: boolean;
}

export interface NavGroupSpec {
  id: NavGroupId;
  labelKey?: NavGroupLabelKey;
  items: NavItemSpec[];
}

export interface BasicLeadershipFlags {
  basicHasLeadership: boolean;
  basicHasScheduleLeadership: boolean;
  hasActiveMinistry: boolean;
  basicHasGroupLeadership: boolean;
  hasActiveGroup: boolean;
}

export interface BuildSidebarInput {
  user: AuthUser | null;
  hasMySchedules: boolean;
  hasSchedulesView: boolean;
  lockedRoutes?: ReadonlySet<string>;
}

/**
 * Rotas raiz cujo match ativo deve ser estritamente exato para evitar falsos positivos
 * entre rotas irmãs/filhas (ex.: `/configuracoes` vs `/configuracoes/site` e `/configuracoes/notificacoes`).
 */
export const SIDEBAR_EXACT_ROOTS: ReadonlySet<string> = new Set([
  '/dashboard',
  '/personal-panel',
  '/membros',
  '/ministerios',
  '/grupos',
  '/escalas',
  '/agenda',
  '/financeiro',
  '/documentos',
  '/minhas-escalas',
  '/minhas-contribuicoes',
  '/meu-perfil',
  '/configuracoes',
  '/configuracoes/assinatura',
  '/configuracoes/notificacoes',
  '/configuracoes/site',
  '/configuracoes/identidade-app',
]);

function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  return pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname;
}

export function isNavHrefActive(pathname: string, href: string): boolean {
  const normalizedPath = normalizePathname(pathname);
  const normalizedHref = normalizePathname(href);

  if (SIDEBAR_EXACT_ROOTS.has(normalizedHref)) {
    return normalizedPath === normalizedHref;
  }

  return (
    normalizedPath === normalizedHref ||
    normalizedPath.startsWith(`${normalizedHref}/`)
  );
}

export function isNavSectionActive(pathname: string, item: NavItemSpec): boolean {
  if (item.children && item.children.length > 0) {
    return item.children.some((child) => isNavHrefActive(pathname, child.href));
  }

  return isNavHrefActive(pathname, item.href);
}

export function getBasicLeadershipFlags(
  user: AuthUser | null,
): BasicLeadershipFlags {
  const memberships = user?.membro?.ministerios ?? [];
  const hasActiveMinistry = memberships.length > 0;
  const groupMemberships = user?.membro?.grupos ?? [];
  const hasActiveGroup = groupMemberships.length > 0;

  if (user?.role !== 'BASIC') {
    return {
      basicHasLeadership: false,
      basicHasScheduleLeadership: false,
      hasActiveMinistry,
      basicHasGroupLeadership: false,
      hasActiveGroup,
    };
  }

  const leadershipMemberships = memberships.filter(
    (membership) =>
      membership.role === 'LEADER' || membership.role === 'ASSISTANT_LEADER',
  );
  const groupLeadershipMemberships = groupMemberships.filter(
    (membership) =>
      membership.role === 'LEADER' || membership.role === 'CO_LEADER',
  );

  return {
    basicHasLeadership: leadershipMemberships.length > 0,
    basicHasScheduleLeadership: leadershipMemberships.some((membership) =>
      Boolean(membership.ministerio?.usaEscalas),
    ),
    hasActiveMinistry,
    basicHasGroupLeadership: groupLeadershipMemberships.length > 0,
    hasActiveGroup,
  };
}

function applyPlanLock(
  item: NavItemSpec,
  role: Role,
  lockedRoutes?: ReadonlySet<string>,
): NavItemSpec | null {
  if (!lockedRoutes?.has(item.href)) {
    return item;
  }

  if (role === 'ADMIN') {
    return {
      href: item.href,
      labelKey: item.labelKey,
      iconKey: item.iconKey,
      lockedByPlan: true,
    };
  }

  return null;
}

function buildFinanceItem(
  user: AuthUser,
  lockedRoutes?: ReadonlySet<string>,
): NavItemSpec | null {
  const isLocked = Boolean(lockedRoutes?.has('/financeiro'));

  // Precedência de plano (FT-025): prevalece antes de financePermission e financeCanBootstrap
  if (isLocked) {
    if (user.role === 'ADMIN') {
      return {
        href: '/financeiro',
        labelKey: 'finance',
        iconKey: 'finance',
        lockedByPlan: true,
      };
    }
    return null;
  }

  const hasFinanceAccess =
    Boolean(user.financePermission) ||
    (user.role === 'ADMIN' && Boolean(user.financeCanBootstrap));

  if (!hasFinanceAccess) {
    return null;
  }

  const isReadOnlyViewer = user.financePermission === 'FINANCE_VIEWER';

  return {
    href: '/financeiro',
    labelKey: 'finance',
    iconKey: 'finance',
    children: [
      {
        href: '/financeiro',
        labelKey: isReadOnlyViewer ? 'overview' : 'manage',
        iconKey: isReadOnlyViewer ? 'overview' : 'manage',
      },
      { href: '/financeiro/visualizacao', labelKey: 'view', iconKey: 'view' },
      { href: '/financeiro/exportacao', labelKey: 'export', iconKey: 'export' },
    ],
  };
}

function pushIfPresent(list: NavItemSpec[], item: NavItemSpec | null) {
  if (item) list.push(item);
}

export function buildSidebarGroups({
  user,
  hasMySchedules,
  hasSchedulesView,
  lockedRoutes,
}: BuildSidebarInput): NavGroupSpec[] {
  if (!user || user.role === 'SUPER_ADMIN') {
    return [];
  }

  const hasLinkedMember = Boolean(user.membro?.id);
  const canSeeContributions = Boolean(
    hasLinkedMember &&
      user.tenant?.planCapabilities?.financeiro !== false &&
      !lockedRoutes?.has('/financeiro'),
  );

  if (user.role === 'BASIC') {
    const {
      basicHasLeadership,
      basicHasScheduleLeadership,
      basicHasGroupLeadership,
    } = getBasicLeadershipFlags(user);

    const personalItems: NavItemSpec[] = [
      {
        href: '/personal-panel',
        labelKey: 'personalPanel',
        iconKey: 'personalPanel',
      },
    ];

    if (hasLinkedMember && hasMySchedules) {
      personalItems.push({
        href: '/minhas-escalas',
        labelKey: 'mySchedules',
        iconKey: 'schedules',
      });
    }

    if (!basicHasScheduleLeadership && hasSchedulesView) {
      personalItems.push({
        href: '/escalas/visualizacao',
        labelKey: 'schedules',
        iconKey: 'schedules',
      });
    }

    if (!basicHasLeadership) {
      personalItems.push({
        href: '/agenda/visualizacao',
        labelKey: 'agenda',
        iconKey: 'agenda',
      });
    }

    if (!basicHasGroupLeadership && !lockedRoutes?.has('/grupos')) {
      personalItems.push({
        href: '/grupos/visualizacao',
        labelKey: 'groups',
        iconKey: 'groups',
      });
    }

    if (canSeeContributions) {
      personalItems.push({
        href: '/minhas-contribuicoes',
        labelKey: 'contributions',
        iconKey: 'contributions',
      });
    }

    const managementItems: NavItemSpec[] = [];

    if (basicHasLeadership) {
      pushIfPresent(
        managementItems,
        applyPlanLock(
          {
            href: '/membros/visualizacao',
            labelKey: 'membersView',
            iconKey: 'members',
          },
          user.role,
          lockedRoutes,
        ),
      );
      pushIfPresent(
        managementItems,
        applyPlanLock(
          {
            href: '/ministerios',
            labelKey: 'ministries',
            iconKey: 'ministries',
            children: [
              { href: '/ministerios', labelKey: 'manage', iconKey: 'manage' },
              {
                href: '/ministerios/visualizacao',
                labelKey: 'view',
                iconKey: 'view',
              },
            ],
          },
          user.role,
          lockedRoutes,
        ),
      );

      if (basicHasScheduleLeadership) {
        pushIfPresent(
          managementItems,
          applyPlanLock(
            {
              href: '/escalas',
              labelKey: 'schedules',
              iconKey: 'schedules',
              children: [
                { href: '/escalas', labelKey: 'manage', iconKey: 'manage' },
                {
                  href: '/escalas/visualizacao',
                  labelKey: 'view',
                  iconKey: 'view',
                },
              ],
            },
            user.role,
            lockedRoutes,
          ),
        );
      }

      pushIfPresent(
        managementItems,
        applyPlanLock(
          {
            href: '/agenda',
            labelKey: 'agenda',
            iconKey: 'agenda',
            children: [
              { href: '/agenda', labelKey: 'manage', iconKey: 'manage' },
              {
                href: '/agenda/visualizacao',
                labelKey: 'view',
                iconKey: 'view',
              },
            ],
          },
          user.role,
          lockedRoutes,
        ),
      );
    }

    pushIfPresent(managementItems, buildFinanceItem(user, lockedRoutes));

    if (basicHasGroupLeadership) {
      pushIfPresent(
        managementItems,
        applyPlanLock(
          {
            href: '/grupos',
            labelKey: 'groups',
            iconKey: 'groups',
            children: [
              { href: '/grupos', labelKey: 'manage', iconKey: 'manage' },
              {
                href: '/grupos/visualizacao',
                labelKey: 'view',
                iconKey: 'view',
              },
            ],
          },
          user.role,
          lockedRoutes,
        ),
      );
    }

    const communicationItems: NavItemSpec[] = [];
    if (basicHasLeadership) {
      pushIfPresent(
        communicationItems,
        applyPlanLock(
          {
            href: '/configuracoes/notificacoes',
            labelKey: 'notifications',
            iconKey: 'notifications',
          },
          user.role,
          lockedRoutes,
        ),
      );
    }

    const groups: NavGroupSpec[] = [];
    const hasSecondaryGroups =
      managementItems.length > 0 || communicationItems.length > 0;

    if (personalItems.length > 0) {
      groups.push({
        id: 'personal',
        ...(hasSecondaryGroups ? { labelKey: 'groupPersonal' } : {}),
        items: personalItems,
      });
    }

    if (managementItems.length > 0) {
      groups.push({
        id: 'management',
        labelKey: 'groupManagement',
        items: managementItems,
      });
    }

    if (communicationItems.length > 0) {
      groups.push({
        id: 'communication',
        labelKey: 'groupCommunication',
        items: communicationItems,
      });
    }

    return groups;
  }

  // ADMIN e STAFF
  const topItems: NavItemSpec[] = [
    { href: '/dashboard', labelKey: 'dashboard', iconKey: 'dashboard' },
  ];

  const managementItems: NavItemSpec[] = [];
  pushIfPresent(
    managementItems,
    applyPlanLock(
      {
        href: '/membros',
        labelKey: 'members',
        iconKey: 'members',
        children: [
          { href: '/membros', labelKey: 'manage', iconKey: 'manage' },
          { href: '/membros/visualizacao', labelKey: 'view', iconKey: 'view' },
          { href: '/membros/exportacao', labelKey: 'export', iconKey: 'export' },
        ],
      },
      user.role,
      lockedRoutes,
    ),
  );
  pushIfPresent(
    managementItems,
    applyPlanLock(
      {
        href: '/ministerios',
        labelKey: 'ministries',
        iconKey: 'ministries',
        children: [
          { href: '/ministerios', labelKey: 'manage', iconKey: 'manage' },
          {
            href: '/ministerios/visualizacao',
            labelKey: 'view',
            iconKey: 'view',
          },
          {
            href: '/ministerios/exportacao',
            labelKey: 'export',
            iconKey: 'export',
          },
        ],
      },
      user.role,
      lockedRoutes,
    ),
  );
  pushIfPresent(
    managementItems,
    applyPlanLock(
      {
        href: '/escalas',
        labelKey: 'schedules',
        iconKey: 'schedules',
        children: [
          { href: '/escalas', labelKey: 'manage', iconKey: 'manage' },
          { href: '/escalas/visualizacao', labelKey: 'view', iconKey: 'view' },
          { href: '/escalas/exportacao', labelKey: 'export', iconKey: 'export' },
        ],
      },
      user.role,
      lockedRoutes,
    ),
  );
  pushIfPresent(
    managementItems,
    applyPlanLock(
      {
        href: '/agenda',
        labelKey: 'agenda',
        iconKey: 'agenda',
        children: [
          { href: '/agenda', labelKey: 'manage', iconKey: 'manage' },
          { href: '/agenda/visualizacao', labelKey: 'view', iconKey: 'view' },
          { href: '/agenda/exportacao', labelKey: 'export', iconKey: 'export' },
        ],
      },
      user.role,
      lockedRoutes,
    ),
  );
  pushIfPresent(
    managementItems,
    applyPlanLock(
      {
        href: '/grupos',
        labelKey: 'groups',
        iconKey: 'groups',
        children: [
          { href: '/grupos', labelKey: 'manage', iconKey: 'manage' },
          { href: '/grupos/visualizacao', labelKey: 'view', iconKey: 'view' },
          { href: '/grupos/exportacao', labelKey: 'export', iconKey: 'export' },
        ],
      },
      user.role,
      lockedRoutes,
    ),
  );
  pushIfPresent(managementItems, buildFinanceItem(user, lockedRoutes));
  pushIfPresent(
    managementItems,
    applyPlanLock(
      {
        href: '/documentos',
        labelKey: 'documents',
        iconKey: 'documents',
      },
      user.role,
      lockedRoutes,
    ),
  );

  const adminItems: NavItemSpec[] = [];
  pushIfPresent(
    adminItems,
    applyPlanLock(
      {
        href: '/configuracoes/notificacoes',
        labelKey: 'notifications',
        iconKey: 'notifications',
      },
      user.role,
      lockedRoutes,
    ),
  );
  pushIfPresent(
    adminItems,
    applyPlanLock(
      {
        href: '/configuracoes/site',
        labelKey: 'website',
        iconKey: 'website',
      },
      user.role,
      lockedRoutes,
    ),
  );
  if (user.role === 'ADMIN') {
    adminItems.push({
      href: '/configuracoes/identidade-app',
      labelKey: 'identityApp',
      iconKey: 'identityApp',
    });
    adminItems.push({
      href: '/configuracoes/assinatura',
      labelKey: 'subscription',
      iconKey: 'subscription',
    });
    adminItems.push({
      href: '/configuracoes',
      labelKey: 'settings',
      iconKey: 'settings',
    });
  }

  const personalItems: NavItemSpec[] = [];
  if (hasLinkedMember) {
    personalItems.push({
      href: '/personal-panel',
      labelKey: 'personalPanel',
      iconKey: 'personalPanel',
    });
    if (hasMySchedules) {
      personalItems.push({
        href: '/minhas-escalas',
        labelKey: 'mySchedules',
        iconKey: 'schedules',
      });
    }
    if (canSeeContributions) {
      personalItems.push({
        href: '/minhas-contribuicoes',
        labelKey: 'contributions',
        iconKey: 'contributions',
      });
    }
  }

  const groups: NavGroupSpec[] = [
    { id: 'top', items: topItems },
  ];

  if (managementItems.length > 0) {
    groups.push({
      id: 'management',
      labelKey: 'groupManagement',
      items: managementItems,
    });
  }

  if (adminItems.length > 0) {
    groups.push({
      id: 'admin',
      labelKey: 'groupAdmin',
      items: adminItems,
    });
  }

  if (personalItems.length > 0) {
    groups.push({
      id: 'personal',
      labelKey: 'groupPersonal',
      items: personalItems,
    });
  }

  return groups;
}
