'use client';

import { usePathname } from 'next/navigation';
import { NotificationBellInbox } from './notification-bell-inbox';
import { useAuthUser } from '@/contexts/auth-user-context';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/dashboard': 'Dashboard',
  '/personal-panel': 'Painel Pessoal',
  '/membros': 'Gerenciamento Membros',
  '/membros/exportacao': 'Exportação Membros',
  '/membros/visualizacao': 'Visualização Membros',
  '/ministerios': 'Gerenciamento Ministérios',
  '/ministerios/visualizacao': 'Visualização Ministérios',
  '/ministerios/exportacao': 'Exportação Ministérios',
  '/ministerios/infantil': 'Ministério Infantil',
  '/ministerios/louvor': 'Ministério Louvor',
  '/ministerios/midia': 'Ministério Mídia',
  '/escalas': 'Gerenciamento Escalas',
  '/escalas/exportacao': 'Exportação Escalas',
  '/escalas/visualizacao': 'Visualização Escalas',
  '/minhas-escalas': 'Minhas Escalas',
  '/minhas-contribuicoes': 'Minhas Contribuições',
  '/agenda': 'Gerenciamento Agenda',
  '/agenda/exportacao': 'Exportação Agenda',
  '/agenda/visualizacao': 'Visualização Agenda',
  '/financeiro': 'Gerenciamento Financeiro',
  '/financeiro/exportacao': 'Exportação Financeira',
  '/financeiro/visualizacao': 'Visualização Financeira',
  '/documentos': 'Central de Documentos',
  '/grupos': 'Grupos',
  '/integracoes': 'Integrações',
  '/configuracoes': 'Configurações',
  '/configuracoes/assinatura': 'Plano & Assinatura',
  '/configuracoes/notificacoes': 'Central de Notificações',
  '/configuracoes/site': 'Site da Comunidade',
  '/configuracoes/identidade-app': 'Identidade & App',
  '/meu-perfil': 'Meu Perfil',
  '/onboarding': 'Primeiros Passos',
};

interface HeaderProps {
  onMenuClick: () => void;
  fallbackTenantName?: string | null;
}

function fallbackPageTitle(pathname: string) {
  const segment = pathname.split('/').filter(Boolean).at(-1);
  if (!segment) return 'Dashboard';

  return decodeURIComponent(segment)
    .replace(/[-_]+/g, ' ')
    .replace(/^./u, (character) => character.toLocaleUpperCase('pt-BR'));
}

export function Header({ onMenuClick, fallbackTenantName = null }: HeaderProps) {
  const pathname = usePathname();
  const { user } = useAuthUser();
  const displayedTenantName = user?.tenant?.nome ?? (!user ? fallbackTenantName : null);

  const isFinanceRoot = pathname === '/financeiro' || pathname === '/financeiro/';
  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    'pt-BR',
    user?.tenant?.groupTerminologyCustom,
  );
  const groupTitle =
    pathname === '/grupos' || pathname === '/grupos/'
      ? groupLabels.manageTitle
      : pathname.startsWith('/grupos/visualizacao')
        ? groupLabels.viewTitle
        : pathname.startsWith('/grupos/exportacao')
          ? groupLabels.exportTitle
          : null;

  const title =
    groupTitle ??
    (isFinanceRoot && user?.financePermission === 'FINANCE_VIEWER'
      ? 'Visão Geral Financeira'
      : Object.entries(PAGE_TITLES)
          .sort((a, b) => b[0].length - a[0].length)
          .find(([path]) => pathname === path || pathname.startsWith(path + '/'))?.[1] ??
        fallbackPageTitle(pathname));

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-4 border-b border-gray-200 bg-white px-4 md:px-6">
      {/* Hamburguer (mobile) */}
      <button
        id="sidebar-toggle"
        type="button"
        onClick={onMenuClick}
        className="lg:hidden -ml-1.5 inline-flex items-center justify-center p-2 rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring transition touch-manipulation"
        aria-label="Abrir menu"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Título */}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold leading-tight text-gray-900">{title}</h1>
        {displayedTenantName && (
          <p className="truncate text-[11px] text-gray-500 lg:hidden">{displayedTenantName}</p>
        )}
      </div>

      <NotificationBellInbox />
    </header>
  );
}
