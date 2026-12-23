'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { addMonths, format, startOfMonth, endOfMonth } from 'date-fns';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { AddToCalendarButton } from '@/components/app/add-to-calendar-button';
import { CarteirinhaModal } from '@/components/app/carteirinha-modal';
import { PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { CompletarCadastroModal, isCadastroIncompleto } from '@/components/app/completar-cadastro-modal';
import { ArrowRight, CalendarCheck2, Lock, QrCode, Sparkles, Ticket } from 'lucide-react';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';
import { GrupoMeetingAttendanceModal } from '@/components/grupos/grupo-meeting-attendance-modal';
import { EventoTicketModal } from '@/components/app/evento-ticket-modal';
import { getMemberDisplayName } from '@/components/app/escala-shared';
import { api } from '@/lib/api';
import { mapEscalaToCalendarEvent, mapEventoToCalendarEvent } from '@/lib/calendar-url-builder';
import { compareCivilDates, formatDate, formatDateWithWeekday, getCivilDateKey, isCivilDateOnOrAfter } from '@/lib/utils';
import { useEventos, useMinhasInscricoes } from '@/hooks/use-eventos';
import { useMinhasEscalas } from '@/hooks/use-escalas-visualizacao';
import { useAuthUser } from '@/contexts/auth-user-context';
import type { AuthUser, Evento, MinhaEscalaItem, Membro, MinhaInscricaoEvento } from '@/types';

type MinisteriosResumo = {
  ministerios: number;
  membros: number;
  aniversariantes: number;
};

type EscalaResumo = {
  ministerioId: string;
  status: string;
};

function getNextSchedule(items: MinhaEscalaItem[], referenceDate: string) {
  return [...items]
    .filter((item) => isCivilDateOnOrAfter(item.data, referenceDate))
    .sort((a, b) => compareCivilDates(a.data, b.data))[0] ?? null;
}

function getNextEvent(events: Evento[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return [...events]
    .filter((event) => new Date(event.dataInicio) >= today)
    .sort((a, b) => new Date(a.dataInicio).getTime() - new Date(b.dataInicio).getTime())[0] ?? null;
}

function DashboardIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 2v4m8-4v4M4 10h16M5 6h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1z" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.944 23.944 0 01-4.014 0M15 18.25a2.25 2.25 0 11-6 0m11.25-5.25a9 9 0 10-18 0c0 5.385 4.243 7.5 4.243 7.5h9.514S21.75 18.385 21.75 13z" />
    </svg>
  );
}

function MinistriesIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V7a2 2 0 00-2-2H7a2 2 0 00-2 2v14m14 0H5m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 6v-4a1 1 0 011-1h2a1 1 0 011 1v4m-4 0h4" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}

function BirthdayIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 15.546c-.523 0-1.046.151-1.5.454a2.704 2.704 0 01-3 0 2.704 2.704 0 00-3 0 2.704 2.704 0 01-3 0 2.704 2.704 0 00-3 0 2.704 2.704 0 01-1.5-.454M9 6l3-3 3 3M9 22V12h6v10" />
    </svg>
  );
}

const QUICK_ACCESS_ICONS = {
  churchDashboard: '📊',
  mySchedules: '📝',
  scheduleFolder: '📋',
  agenda: '🗓️',
  contributions: '💛',
  profile: '👤',
  ministries: '⛪',
} as const;

export default function PersonalPanelPage() {
  const t = useTranslations('dashboardPersonal');
  const router = useRouter();
  const { user, loadingUser } = useAuthUser();
  const hasLinkedMember = Boolean(user?.membro?.id);
  const [today, setToday] = useState('');
  const [ministeriosResumo, setMinisteriosResumo] = useState<MinisteriosResumo | null>(null);
  const [escalasProximoMes, setEscalasProximoMes] = useState<EscalaResumo[]>([]);
  const [carteirinhaOpen, setCarteirinhaOpen] = useState(false);
  const [completarCadastroOpen, setCompletarCadastroOpen] = useState(false);
  const [carteirinhaPendingOpen, setCarteirinhaPendingOpen] = useState(false);
  const [cardUpgradeModalOpen, setCardUpgradeModalOpen] = useState(false);
  const cadastroIncompleto = isCadastroIncompleto(user?.membro);
  const canMemberCardIndividual =
    user?.tenant?.planCapabilities?.memberCardIndividual ?? true;
  const isAdmin = user?.role === 'ADMIN';

  function handleAbrirCarteirinha() {
    if (!canMemberCardIndividual) {
      if (isAdmin) {
        setCardUpgradeModalOpen(true);
      }
      return;
    }
    if (isCadastroIncompleto(user?.membro)) {
      setCarteirinhaPendingOpen(true);
      setCompletarCadastroOpen(true);
    } else {
      setCarteirinhaOpen(true);
    }
  }
  const nextMonthDate = useMemo(() => addMonths(new Date(), 1), []);
  const nextMonthQuery = useMemo(() => ({
    mes: format(nextMonthDate, 'M'),
    ano: format(nextMonthDate, 'yyyy'),
  }), [nextMonthDate]);

  const monthStart = format(startOfMonth(new Date()), 'yyyy-MM-dd');
  const monthEnd = format(endOfMonth(new Date()), 'yyyy-MM-dd');
  const currentMonth = String(new Date().getMonth() + 1);

  const {
    items: minhasEscalas,
    loading: loadingEscalas,
    error: errorEscalas,
  } = useMinhasEscalas();

  const {
    eventos,
    loading: loadingEventos,
    error: errorEventos,
  } = useEventos({ dataInicio: monthStart, dataFim: monthEnd });
  const todayDateKey = getCivilDateKey(new Date()) ?? '';

  useEffect(() => {
    queueMicrotask(() => setToday(formatDate(new Date())));
  }, []);

  useEffect(() => {
    if (loadingUser || !user) return;
    if (user.role !== 'BASIC' && !hasLinkedMember) {
      router.replace('/dashboard');
    }
  }, [hasLinkedMember, loadingUser, router, user]);

  const leadershipMinisterios = useMemo(() => {
    const memberships = (user?.membro?.ministerios ?? []).filter(
      (membership) => membership.role === 'LEADER' || membership.role === 'ASSISTANT_LEADER',
    );

    return Array.from(
      new Map(
        memberships
          .filter((membership) => membership.ministerio?.id)
          .map((membership) => [membership.ministerio!.id, membership.ministerio!]),
      ).values(),
    );
  }, [user]);

  const hasLeadership = leadershipMinisterios.length > 0;
  const leadershipScheduleMinistries = useMemo(
    () => leadershipMinisterios.filter((ministerio) => ministerio.usaEscalas),
    [leadershipMinisterios],
  );
  const hasScheduleLeadership = leadershipScheduleMinistries.length > 0;
  const hasEscalas = minhasEscalas.length > 0;
  const isStaffOrAdmin = Boolean(user && (user.role === 'ADMIN' || user.role === 'STAFF'));
  const { inscricoes: minhasInscricoes, cancelar: cancelarMinhaInscricao } = useMinhasInscricoes();
  const [selectedTicketItem, setSelectedTicketItem] = useState<MinhaInscricaoEvento | null>(null);
  const tReg = useTranslations('eventRegistrations');
  const [attendanceGroupTarget, setAttendanceGroupTarget] = useState<{
    id: string;
    nome: string;
  } | null>(null);
  const myGroups = user?.membro?.grupos ?? [];
  const showMyGroups =
    user?.tenant?.planCapabilities?.gruposCrescimento !== false &&
    myGroups.length > 0;
  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    'pt-BR',
    user?.tenant?.groupTerminologyCustom,
  );

  useEffect(() => {
    if (!user?.membro || !hasLeadership) {
      Promise.resolve().then(() => setMinisteriosResumo(null));
      return;
    }

    api.get<MinisteriosResumo>('/api/ministerios/resumo?scope=personal')
      .then((data) => setMinisteriosResumo(data ?? null))
      .catch(() => setMinisteriosResumo(null));
  }, [hasLeadership, user?.membro]);

  useEffect(() => {
    if (!user?.membro || !hasScheduleLeadership) {
      Promise.resolve().then(() => setEscalasProximoMes([]));
      return;
    }

    api.get<EscalaResumo[]>(`/api/escalas?mes=${nextMonthQuery.mes}&ano=${nextMonthQuery.ano}`)
      .then((data) => setEscalasProximoMes(Array.isArray(data) ? data : []))
      .catch(() => setEscalasProximoMes([]));
  }, [hasScheduleLeadership, nextMonthQuery.ano, nextMonthQuery.mes, user?.membro]);

  const futureSchedules = useMemo(() => {
    return minhasEscalas.filter((item) => isCivilDateOnOrAfter(item.data, todayDateKey));
  }, [minhasEscalas, todayDateKey]);

  const nextSchedule = useMemo(() => getNextSchedule(futureSchedules, todayDateKey), [futureSchedules, todayDateKey]);
  const nextScheduleValue = nextSchedule
    ? formatDateWithWeekday(nextSchedule.data, 'dd/MM')
    : t('stats.nextScheduleNone');
  const pendingCount = useMemo(
    () => futureSchedules.filter((item) => (
      item.escala.status === 'PUBLICADA' &&
      item.statusConfirmacao === 'PENDENTE'
    )).length,
    [futureSchedules],
  );
  const futureEvents = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return eventos.filter((event) => new Date(event.dataInicio) >= now);
  }, [eventos]);
  const nextEvent = useMemo(() => getNextEvent(futureEvents), [futureEvents]);
  const nextEventDescription = nextEvent
    ? `${formatDateWithWeekday(nextEvent.dataInicio, 'dd/MM')}\n${nextEvent.titulo}`
    : t('stats.upcomingEventsEmpty');
  const nextMonthPendingCount = useMemo(() => {
    if (!hasScheduleLeadership) return 0;

    const ledIds = new Set(leadershipScheduleMinistries.map((ministerio) => ministerio.id));
    const publishedIds = new Set(
      escalasProximoMes
        .filter((escala) => escala.status === 'PUBLICADA' && ledIds.has(escala.ministerioId))
        .map((escala) => escala.ministerioId),
    );

    return leadershipScheduleMinistries.filter((ministerio) => !publishedIds.has(ministerio.id)).length;
  }, [escalasProximoMes, hasScheduleLeadership, leadershipScheduleMinistries]);
  const leadershipTopCards = hasLeadership ? [
    {
      key: 'leadershipMinistries',
      title: t('leader.stats.ministries'),
      value: ministeriosResumo?.ministerios ?? leadershipMinisterios.length,
      description: t('leader.stats.ministriesDesc'),
      href: '/ministerios',
      color: 'amber' as const,
      icon: <MinistriesIcon />,
    },
    {
      key: 'leadershipMembers',
      title: t('leader.stats.members'),
      value: ministeriosResumo?.membros ?? 0,
      description: t('leader.stats.membersDesc'),
      href: '/membros/visualizacao',
      color: 'brand' as const,
      icon: <UsersIcon />,
    },
    {
      key: 'leadershipBirthdays',
      title: t('leader.stats.birthdays'),
      value: ministeriosResumo?.aniversariantes ?? 0,
      description: t('leader.stats.birthdaysDesc'),
      href: `/membros/visualizacao?aniversarioMes=${currentMonth}&ordenacao=dataNascimento`,
      color: 'amber' as const,
      icon: <BirthdayIcon />,
    },
    ...(hasScheduleLeadership ? [{
      key: 'leadershipPendingSchedules',
      title: t('leader.stats.nextMonthPending'),
      value: nextMonthPendingCount,
      description: t('leader.stats.nextMonthPendingDesc'),
      href: '/escalas',
      color: 'rose' as const,
      icon: <CalendarIcon />,
    }] : []),
  ] : [];

  const canSaveNextSchedule = Boolean(nextSchedule && nextSchedule.statusConfirmacao !== 'RECUSADO');
  const canSaveNextEvent = Boolean(nextEvent && nextEvent.status === 'AGENDADO');

  const nextScheduleAction = canSaveNextSchedule && nextSchedule ? (
    <AddToCalendarButton
      event={mapEscalaToCalendarEvent(nextSchedule)}
      variant="secondary"
    />
  ) : undefined;

  const nextEventAction = canSaveNextEvent && nextEvent ? (
    <AddToCalendarButton
      event={mapEventoToCalendarEvent(nextEvent)}
      variant="secondary"
    />
  ) : undefined;

  const cards = hasLeadership ? [
    {
      key: 'nextSchedule',
      title: t('stats.nextSchedule'),
      value: nextScheduleValue,
      description: nextSchedule
        ? `${nextSchedule.escala.ministerio?.nome ?? 'Ministério'} · ${nextSchedule.funcao?.nome ?? 'Função'}`
        : t('stats.nextScheduleEmpty'),
      href: '/minhas-escalas',
      color: 'blue' as const,
      icon: <DashboardIcon />,
      action: nextScheduleAction,
    },
    {
      key: 'pending',
      title: t('stats.pending'),
      value: pendingCount,
      description: t('stats.pendingDesc'),
      href: '/minhas-escalas',
      color: 'rose' as const,
      icon: <BellIcon />,
    },
    {
      key: 'upcomingEvents',
      title: t('stats.upcomingEvents'),
      value: futureEvents.length,
      description: nextEventDescription,
      href: '/agenda/visualizacao',
      color: 'emerald' as const,
      icon: <CalendarIcon />,
      action: nextEventAction,
    },
  ] : hasEscalas ? [
    {
      key: 'nextSchedule',
      title: t('stats.nextSchedule'),
      value: nextScheduleValue,
      description: nextSchedule
        ? `${nextSchedule.escala.ministerio?.nome ?? 'Ministério'} · ${nextSchedule.funcao?.nome ?? 'Função'}`
        : t('stats.nextScheduleEmpty'),
      href: '/minhas-escalas',
      color: 'blue' as const,
      icon: <DashboardIcon />,
      action: nextScheduleAction,
    },
    {
      key: 'pending',
      title: t('stats.pending'),
      value: pendingCount,
      description: t('stats.pendingDesc'),
      href: '/minhas-escalas',
      color: 'rose' as const,
      icon: <BellIcon />,
    },
    {
      key: 'upcomingEvents',
      title: t('stats.upcomingEvents'),
      value: futureEvents.length,
      description: nextEventDescription,
      href: '/agenda/visualizacao',
      color: 'emerald' as const,
      icon: <CalendarIcon />,
      action: nextEventAction,
    },
  ] : [
    {
      key: 'upcomingEvents',
      title: t('stats.upcomingEvents'),
      value: futureEvents.length,
      description: nextEventDescription,
      href: '/agenda/visualizacao',
      color: 'emerald' as const,
      icon: <CalendarIcon />,
      action: nextEventAction,
    },
  ];

  const error = errorEscalas || errorEventos;
  const loading = loadingEscalas || loadingEventos;
  const canSeeContributions = Boolean(
    hasLinkedMember && user?.tenant?.planCapabilities?.financeiro !== false,
  );
  const quickAccessItems = hasLeadership
    ? [
        ...(isStaffOrAdmin
          ? [{ href: '/dashboard', label: t('leader.quickLinks.churchDashboard'), emoji: QUICK_ACCESS_ICONS.churchDashboard }]
          : []),
        { href: '/ministerios', label: t('leader.quickLinks.ministries'), emoji: QUICK_ACCESS_ICONS.ministries },
        ...(hasScheduleLeadership
          ? [{ href: '/escalas', label: t('leader.quickLinks.schedules'), emoji: QUICK_ACCESS_ICONS.scheduleFolder }]
          : []),
        ...(hasEscalas ? [{ href: '/minhas-escalas', label: t('leader.quickLinks.viewSchedules'), emoji: QUICK_ACCESS_ICONS.mySchedules }] : []),
        ...(canSeeContributions ? [{ href: '/minhas-contribuicoes', label: t('leader.quickLinks.contributions'), emoji: QUICK_ACCESS_ICONS.contributions }] : []),
        { href: '/agenda', label: t('leader.quickLinks.agenda'), emoji: QUICK_ACCESS_ICONS.agenda },
        { href: '/meu-perfil', label: t('leader.quickLinks.profile'), emoji: QUICK_ACCESS_ICONS.profile },
      ]
    : [
        ...(isStaffOrAdmin
          ? [{ href: '/dashboard', label: t('quickLinks.churchDashboard'), emoji: QUICK_ACCESS_ICONS.churchDashboard }]
          : []),
        ...(hasEscalas ? [{ href: '/minhas-escalas', label: t('quickLinks.viewSchedules'), emoji: QUICK_ACCESS_ICONS.mySchedules }] : []),
        ...(canSeeContributions ? [{ href: '/minhas-contribuicoes', label: t('quickLinks.contributions'), emoji: QUICK_ACCESS_ICONS.contributions }] : []),
        { href: '/agenda/visualizacao', label: t('quickLinks.agenda'), emoji: QUICK_ACCESS_ICONS.agenda },
        { href: '/meu-perfil', label: t('quickLinks.profile'), emoji: QUICK_ACCESS_ICONS.profile },
      ];
  const rawMemberName = user?.membro ? getMemberDisplayName(user.membro) : '';
  const memberDisplayName = rawMemberName && rawMemberName !== '-' ? rawMemberName : (user?.nome || '');
  const headerTitle = hasLeadership
    ? `${t('greeting', { name: memberDisplayName ? `, ${memberDisplayName}` : '' })} 👋`
    : hasEscalas
      ? `${t('greeting', { name: memberDisplayName ? `, ${memberDisplayName}` : '' })} 👋`
      : t('noMinistry.greeting', { name: memberDisplayName });
  const headerSubtitle = hasLeadership
    ? t('leader.subtitle', { date: today })
    : hasEscalas
      ? t('subtitle', { date: today })
      : t('noMinistry.subtitle', { date: today });

  if (!loadingUser && user && user.role !== 'BASIC' && !hasLinkedMember) {
    return null;
  }

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title={headerTitle}
        description={headerSubtitle}
        action={
          user?.membro && (canMemberCardIndividual || isAdmin) ? (
            <button
              type="button"
              onClick={handleAbrirCarteirinha}
              className="relative inline-flex items-center gap-2 rounded-xl border border-accent-soft-border bg-accent-soft px-3.5 py-2 text-xs font-bold text-accent-ink shadow-2xs transition-all hover:bg-accent-soft-hover"
            >
              {canMemberCardIndividual ? (
                <svg className="h-4 w-4 text-accent-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                </svg>
              ) : (
                <Lock className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span>Minha Carteirinha</span>
              {canMemberCardIndividual && cadastroIncompleto && (
                <span className="relative flex h-2 w-2 ml-0.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-ring opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-ink" />
                </span>
              )}
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm flex items-center gap-2">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
          </svg>
          {t('errorLoading')}
        </div>
      )}

      {isStaffOrAdmin && !user?.membro && (
        <div className="mb-6 rounded-2xl border border-accent-soft-border bg-accent-soft/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">{t('noMemberLink.title')}</h2>
              <p className="mt-0.5 text-xs text-gray-600">{t('noMemberLink.description')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/membros"
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent-soft-border bg-white px-3 py-2 text-xs font-semibold text-accent-ink shadow-2xs transition hover:bg-accent-soft"
            >
              <span>{t('noMemberLink.manageMembers')}</span>
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-foreground shadow-2xs transition hover:bg-brand-hover"
            >
              <span>{t('noMemberLink.openChurchDashboard')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {hasLeadership && (
        <div className="grid gap-4 mb-4 sm:grid-cols-2 lg:grid-cols-4">
          {leadershipTopCards.map((card) => (
            <StatCard
              key={card.key}
              title={card.title}
              value={card.value}
              description={card.description}
              icon={card.icon}
              color={card.color}
              loading={loading}
              href={card.href}
            />
          ))}
        </div>
      )}

      <div className={`grid grid-cols-1 gap-4 mb-6 ${hasLeadership ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
        {cards.map((card) => (
          <StatCard
            key={card.key}
            title={card.title}
            value={card.value}
            description={card.description}
            icon={card.icon}
            color={card.color}
            loading={loading}
            href={card.href}
            action={card.action}
          />
        ))}
      </div>

      {showMyGroups && (
        <div className="mb-6 w-full rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-gray-800">
              Meus {groupLabels.shortPlural}
            </h3>
            <Link
              href="/grupos/visualizacao"
              className="text-xs font-medium text-brand hover:underline"
            >
              Ver todos
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {myGroups.map((gm) => {
              const isLeader = gm.role === 'LEADER' || gm.role === 'CO_LEADER';
              return (
                <div
                  key={gm.grupoId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">
                      {gm.grupo.nome}
                    </p>
                    <p className="text-xs text-gray-500">
                      {gm.role === 'LEADER'
                        ? 'Líder'
                        : gm.role === 'CO_LEADER'
                          ? 'Co-líder'
                          : 'Membro'}
                      {gm.isHost ? ' · Anfitrião' : ''}
                    </p>
                  </div>
                  {isLeader && (
                    <button
                      type="button"
                      onClick={() =>
                        setAttendanceGroupTarget({
                          id: gm.grupoId,
                          nome: gm.grupo.nome,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-brand-foreground hover:opacity-95 transition"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      Registrar Encontro
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {minhasInscricoes.length > 0 && (
        <div className="w-full rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-gray-800">
              <Ticket className="h-4 w-4 text-brand" />
              {tReg('myRegistrationsTitle')}
            </h3>
            <Link
              href="/agenda/visualizacao"
              className="text-xs font-medium text-brand hover:underline"
            >
              Ver agenda
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {minhasInscricoes.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {item.evento.titulo}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatDate(item.evento.dataInicio, 'dd/MM/yyyy HH:mm')} ·{' '}
                    <span className="font-mono font-semibold text-accent-ink">
                      {item.codigoConfirmacao}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicketItem(item)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-foreground transition hover:bg-brand-hover sm:w-auto sm:py-1.5"
                >
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  {tReg('viewTicket')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <h3 className="text-base font-semibold text-gray-800 mb-4">{t('quickAccess')}</h3>
        <div
          className={`grid grid-cols-1 gap-3 ${
            quickAccessItems.length >= 6
              ? 'sm:grid-cols-3 lg:grid-cols-6'
              : quickAccessItems.length === 5
                ? 'sm:grid-cols-2 lg:grid-cols-5'
                : quickAccessItems.length === 4
                  ? 'sm:grid-cols-2 lg:grid-cols-4'
                  : quickAccessItems.length === 3
                    ? 'sm:grid-cols-3'
                    : 'md:grid-cols-2'
          }`}
        >
          {quickAccessItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-2 p-4 rounded-xl bg-gray-50 hover:bg-accent-soft hover:border-accent-soft-border border border-transparent transition-all group"
            >
              <span className="text-2xl">{item.emoji}</span>
              <span className="text-xs font-medium text-gray-600 group-hover:text-accent-ink text-center">
                {item.label}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {user?.membro && (
        <>
          <CompletarCadastroModal
            isOpen={completarCadastroOpen}
            onClose={() => {
              setCompletarCadastroOpen(false);
              setCarteirinhaPendingOpen(false);
            }}
            onSuccess={() => {
              setCompletarCadastroOpen(false);
              if (carteirinhaPendingOpen) {
                setCarteirinhaPendingOpen(false);
                setCarteirinhaOpen(true);
              }
            }}
          />
          <CarteirinhaModal
            isOpen={carteirinhaOpen}
            onClose={() => setCarteirinhaOpen(false)}
            membro={user.membro as unknown as Membro}
            churchName={user.tenant?.nome}
            churchLogoUrl={user.tenant?.logoUrl}
            presidenteNome={user.tenant?.presidenteNome}
          />
          <PlanUpgradeGate
            variant="modal"
            open={cardUpgradeModalOpen}
            onClose={() => setCardUpgradeModalOpen(false)}
            feature="memberCardIndividual"
            currentPlan={user.tenant?.plano}
            tenantName={user.tenant?.nome}
          />
          <GrupoMeetingAttendanceModal
            open={Boolean(attendanceGroupTarget)}
            grupoId={attendanceGroupTarget?.id ?? null}
            grupoNome={attendanceGroupTarget?.nome}
            onClose={() => setAttendanceGroupTarget(null)}
            onSaved={() => setAttendanceGroupTarget(null)}
          />
        </>
      )}

      <EventoTicketModal
        open={Boolean(selectedTicketItem)}
        onClose={() => setSelectedTicketItem(null)}
        organizationName={user?.tenant?.nome || 'OneElo'}
        organizationLogoUrl={user?.tenant?.logoUrl}
        tenantSlug={user?.tenant?.slug}
        evento={
          selectedTicketItem
            ? {
                id: selectedTicketItem.evento.id,
                titulo: selectedTicketItem.evento.titulo,
                dataInicio: selectedTicketItem.evento.dataInicio,
                dataFim: selectedTicketItem.evento.dataFim,
                local: selectedTicketItem.evento.local,
                tipo: selectedTicketItem.evento.tipo,
                status: selectedTicketItem.evento.status,
              }
            : null
        }
        inscricao={selectedTicketItem}
        onCancelRegistration={async (id) => {
          await cancelarMinhaInscricao(id);
        }}
      />
    </div>
  );
}
