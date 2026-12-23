'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Palette,
  QrCode,
  Rocket,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  JoinLinkQrModal,
  useJoinLinkControls,
} from '@/components/app/join-link-card';
import {
  evaluateOnboardingChecklist,
  readOnboardingChecklistState,
  writeOnboardingChecklistState,
  type OnboardingChecklistStoredState,
  type OnboardingStepId,
} from '@/lib/onboarding-checklist';
import type { AuthUser, DashboardStats } from '@/types';

interface OnboardingChecklistCardProps {
  user: AuthUser | null;
  stats: DashboardStats | null;
  loading: boolean;
}

const STEP_COPY: Record<
  OnboardingStepId,
  {
    title: string;
    description: string;
    ctaLabel: string;
    icon: typeof Palette;
  }
> = {
  identity: {
    title: 'Personalizar Identidade & App',
    description: 'Adicione o logo, cor da igreja e nome curto do aplicativo.',
    ctaLabel: 'Personalizar',
    icon: Palette,
  },
  members: {
    title: 'Cadastrar 1º Membro / Compartilhar Auto-Cadastro',
    description:
      'Cadastre o primeiro membro ou envie o link de auto-cadastro para a igreja.',
    ctaLabel: 'Novo membro',
    icon: UserPlus,
  },
  ministries_or_groups: {
    title: 'Criar 1º Ministério ou Grupo',
    description:
      'Organize as equipes de serviço ou grupos pequenos da comunidade.',
    ctaLabel: 'Criar ministério',
    icon: Users,
  },
  events: {
    title: 'Criar 1º Evento/Culto na Agenda',
    description:
      'Registre o próximo culto ou encontro no calendário da igreja.',
    ctaLabel: 'Agendar evento',
    icon: CalendarPlus,
  },
};

export function OnboardingChecklistCard({
  user,
  stats,
  loading,
}: OnboardingChecklistCardProps) {
  const tenantId = user?.tenantId ?? null;
  const tenant = user?.tenant ?? null;

  const [storedState, setStoredState] =
    useState<OnboardingChecklistStoredState | null>(null);
  const [storageHydrated, setStorageHydrated] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      setStoredState(readOnboardingChecklistState(tenantId));
      setStorageHydrated(true);
    });
  }, [tenantId]);

  const joinControls = useJoinLinkControls({
    slug: tenant?.slug,
    tenantName: tenant?.nome,
    canUseCustomDomain: tenant?.planCapabilities?.customDomain === true,
  });

  const evaluation = evaluateOnboardingChecklist({
    role: user?.role,
    tenantId,
    tenant,
    stats,
    loading: loading || !storageHydrated,
    storedState,
  });

  useEffect(() => {
    if (!tenantId || !evaluation.shouldPersistState) return;
    writeOnboardingChecklistState(tenantId, evaluation.shouldPersistState);
    queueMicrotask(() => {
      setStoredState(evaluation.shouldPersistState);
    });
  }, [tenantId, evaluation.shouldPersistState]);

  function handleDismiss(nextState: 'dismissed' | 'completed') {
    if (!tenantId) return;
    writeOnboardingChecklistState(tenantId, nextState);
    setStoredState(nextState);
  }

  if (!evaluation.visible) {
    return null;
  }

  const progressPercent = Math.round(
    (evaluation.completedCount / evaluation.totalCount) * 100,
  );

  if (evaluation.mode === 'celebration') {
    return (
      <section
        aria-label="Primeiros Passos da Igreja"
        className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 sm:p-6 shadow-xs"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">
                  Primeiros Passos da Igreja
                </h2>
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {evaluation.completedCount} de {evaluation.totalCount}{' '}
                  concluídos
                </span>
              </div>
              <p className="text-sm text-gray-700">
                Tudo pronto! Sua igreja já concluiu a configuração inicial no
                One Elo.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleDismiss('completed')}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-xs transition-colors hover:bg-brand-hover"
          >
            <Check className="h-4 w-4" />
            Concluir guia
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <section
        aria-label="Primeiros Passos da Igreja"
        className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-xs">
              <Rocket className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">
                  Primeiros Passos da Igreja
                </h2>
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
                  {evaluation.completedCount} de {evaluation.totalCount}{' '}
                  concluídos
                </span>
              </div>
              <p className="mt-0.5 text-sm text-gray-500">
                Configure o essencial para começar a usar o painel com a sua
                comunidade.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleDismiss('dismissed')}
            className="inline-flex items-center gap-1 self-start rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-3.5 w-3.5" />
            Dispensar guia
          </button>
        </div>

        {/* Barra de progresso na cor --theme-brand */}
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-gray-100"
          role="progressbar"
          aria-valuenow={evaluation.completedCount}
          aria-valuemin={0}
          aria-valuemax={evaluation.totalCount}
        >
          <div
            className="h-full rounded-full bg-brand transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <ul className="mt-4 divide-y divide-gray-100">
          {evaluation.steps.map((step) => {
            const copy = STEP_COPY[step.id];
            const StepIcon = copy.icon;

            return (
              <li
                key={step.id}
                className="flex flex-col gap-3 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {step.done ? (
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-gray-300 bg-white">
                      <StepIcon className="h-3 w-3 text-gray-400" />
                    </span>
                  )}

                  <div className="min-w-0">
                    <p
                      className={
                        step.done
                          ? 'text-sm font-medium text-gray-400 line-through'
                          : 'text-sm font-semibold text-gray-900'
                      }
                    >
                      {copy.title}
                    </p>
                    <p className="text-xs text-gray-500">{copy.description}</p>
                  </div>
                </div>

                {!step.done && (
                  <div className="flex flex-wrap items-center gap-2 pl-8 sm:pl-0 shrink-0">
                    {step.id === 'members' && joinControls.joinUrl && (
                      <>
                        <button
                          type="button"
                          onClick={joinControls.handleCopy}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-2xs transition-colors hover:bg-gray-50"
                        >
                          {joinControls.copied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copiado!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-gray-500" />
                              <span>Copiar link</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => joinControls.setQrModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-2xs transition-colors hover:bg-gray-50"
                        >
                          <QrCode className="h-3.5 w-3.5 text-accent-ink" />
                          <span>QR Code</span>
                        </button>
                      </>
                    )}

                    <Link
                      href={step.href}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-brand-foreground shadow-2xs transition-colors hover:bg-brand-hover"
                    >
                      <span>{copy.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <JoinLinkQrModal
        isOpen={joinControls.qrModalOpen}
        onClose={() => joinControls.setQrModalOpen(false)}
        joinUrl={joinControls.joinUrl}
        qrDataUrl={joinControls.qrDataUrl}
        preparedQrFiles={joinControls.preparedQrFiles}
        onDownloadQr={joinControls.handleDownloadQr}
        onShareQr={joinControls.handleShareQr}
        onSaveQr={joinControls.handleSaveQr}
        onClosePrepared={() => joinControls.setPreparedQrFiles([])}
      />
    </>
  );
}
