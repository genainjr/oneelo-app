'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, FileImage, FileText, Loader2, Play } from 'lucide-react';
import { api } from '@/lib/api';

type AgendamentoConfig = {
  semanalAtivo: boolean;
  semanalDia: number;
  semanalUltimaExecucao: string | null;
  mensalAtivo: boolean;
  mensalDia: number;
  mensalUltimaExecucao: string | null;
};

export function AgendamentoExportacaoTab() {
  const [semanalAtivo, setSemanalAtivo] = useState(false);
  const [semanalDia, setSemanalDia] = useState(1);
  const [semanalUltimaExecucao, setSemanalUltimaExecucao] = useState<string | null>(null);

  const [mensalAtivo, setMensalAtivo] = useState(false);
  const [mensalDia, setMensalDia] = useState(1);
  const [mensalUltimaExecucao, setMensalUltimaExecucao] = useState<string | null>(null);

  const [initialConfig, setInitialConfig] = useState<{
    semanalAtivo: boolean;
    semanalDia: number;
    mensalAtivo: boolean;
    mensalDia: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [runningNow, setRunningNow] = useState(false);
  const [runFeedback, setRunFeedback] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<AgendamentoConfig>('/api/escalas/agendamento-exportacao')
      .then((res) => {
        setSemanalAtivo(res.semanalAtivo);
        setSemanalDia(res.semanalDia);
        setSemanalUltimaExecucao(res.semanalUltimaExecucao);
        setMensalAtivo(res.mensalAtivo);
        setMensalDia(res.mensalDia);
        setMensalUltimaExecucao(res.mensalUltimaExecucao);
        setInitialConfig({
          semanalAtivo: res.semanalAtivo,
          semanalDia: res.semanalDia,
          mensalAtivo: res.mensalAtivo,
          mensalDia: res.mensalDia,
        });
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const hasChanges =
    initialConfig !== null &&
    (semanalAtivo !== initialConfig.semanalAtivo ||
      semanalDia !== initialConfig.semanalDia ||
      mensalAtivo !== initialConfig.mensalAtivo ||
      mensalDia !== initialConfig.mensalDia);

  async function handleSave() {
    if (!hasChanges) return;
    setSaving(true);
    setSaved(false);
    try {
      const res = await api.patch<AgendamentoConfig>('/api/escalas/agendamento-exportacao', {
        semanalAtivo,
        semanalDia,
        mensalAtivo,
        mensalDia,
      });
      setSemanalUltimaExecucao(res.semanalUltimaExecucao);
      setMensalUltimaExecucao(res.mensalUltimaExecucao);
      setInitialConfig({
        semanalAtivo: res.semanalAtivo,
        semanalDia: res.semanalDia,
        mensalAtivo: res.mensalAtivo,
        mensalDia: res.mensalDia,
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    setRunningNow(true);
    setRunFeedback(null);
    setRunError(null);
    try {
      const res = await api.post<{ enqueuedJobs: number; ministeriosCount: number }>(
        '/api/escalas/agendamento-exportacao/executar-agora',
      );
      setRunFeedback(
        `${res.enqueuedJobs} arquivo(s) enfileirado(s) para ${res.ministeriosCount} ministério(s). Os líderes serão notificados assim que concluídos.`,
      );
    } catch (err: any) {
      setRunError(err?.message || 'Não foi possível disparar a geração agora.');
    } finally {
      setRunningNow(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-lg bg-gray-200" />
          <div className="space-y-2">
            <div className="h-4 w-56 animate-pulse rounded bg-gray-200" />
            <div className="h-3 w-80 animate-pulse rounded bg-gray-100" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />
          <div className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              Exportação Automática de Escalas
            </h2>
            <p className="text-sm text-gray-500">
              Ative um ou ambos os modos. Os arquivos são gerados apenas para ministérios com escala no período e os líderes recebem notificação (In-App e Push) às 07h BRT.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Modo Semanal (PNG) */}
          <div className="rounded-xl border border-gray-200 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                  <FileImage className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    Semanal (PNG)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Imagem pronta para compartilhar com os membros
                  </p>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={semanalAtivo}
                  onChange={(e) => {
                    setSemanalAtivo(e.target.checked);
                    setSaved(false);
                  }}
                  className="h-4 w-4 rounded border-gray-300 accent-brand"
                />
                Ativar
              </label>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Dia da semana
              </label>
              <select
                value={semanalDia}
                disabled={!semanalAtivo}
                onChange={(e) => {
                  setSemanalDia(Number(e.target.value));
                  setSaved(false);
                }}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
              >
                <option value={0}>Domingo</option>
                <option value={1}>Segunda-feira</option>
                <option value={2}>Terça-feira</option>
                <option value={3}>Quarta-feira</option>
                <option value={4}>Quinta-feira</option>
                <option value={5}>Sexta-feira</option>
                <option value={6}>Sábado</option>
              </select>
            </div>

            <p className="mt-3 text-xs text-gray-400">
              {semanalUltimaExecucao
                ? `Última execução: ${new Date(semanalUltimaExecucao).toLocaleString('pt-BR')}`
                : 'Nenhuma execução semanal registrada.'}
            </p>
          </div>

          {/* Modo Mensal (PDF) */}
          <div className="rounded-xl border border-gray-200 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    Mensal (PDF)
                  </h3>
                  <p className="text-xs text-gray-500">
                    PDF completo do mês (na última semana inclui o próximo mês)
                  </p>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={mensalAtivo}
                  onChange={(e) => {
                    setMensalAtivo(e.target.checked);
                    setSaved(false);
                  }}
                  className="h-4 w-4 rounded border-gray-300 accent-brand"
                />
                Ativar
              </label>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Dia do mês (1 a 28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={mensalDia}
                disabled={!mensalAtivo}
                onChange={(e) => {
                  setMensalDia(Math.min(28, Math.max(1, Number(e.target.value) || 1)));
                  setSaved(false);
                }}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
              />
            </div>

            <p className="mt-3 text-xs text-gray-400">
              {mensalUltimaExecucao
                ? `Última execução: ${new Date(mensalUltimaExecucao).toLocaleString('pt-BR')}`
                : 'Nenhuma execução mensal registrada.'}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 pt-4">
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              Agendamento salvo
            </span>
          )}
          {runFeedback && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {runFeedback}
            </span>
          )}
          {runError && (
            <span className="text-xs font-medium text-red-600">{runError}</span>
          )}
          <button
            type="button"
            disabled={runningNow || saving || (!semanalAtivo && !mensalAtivo)}
            onClick={handleRunNow}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {runningNow ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Gerar e notificar agora
          </button>
          <button
            type="button"
            disabled={!hasChanges || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar agendamento
          </button>
        </div>
      </div>
    </div>
  );
}
