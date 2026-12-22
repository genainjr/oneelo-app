'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';

export function AgendamentoExportacaoTab() {
  const [ativo, setAtivo] = useState(false);
  const [frequencia, setFrequencia] = useState<'SEMANAL' | 'MENSAL'>('SEMANAL');
  const [dia, setDia] = useState(1);
  const [formato, setFormato] = useState<'pdf' | 'png'>('pdf');
  const [ultimaExecucao, setUltimaExecucao] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .get<{
        ativo: boolean;
        frequencia: 'SEMANAL' | 'MENSAL';
        dia: number;
        formato: 'pdf' | 'png';
        ultimaExecucao: string | null;
      }>('/api/escalas/agendamento-exportacao')
      .then((res) => {
        setAtivo(res.ativo);
        setFrequencia(res.frequencia);
        setDia(res.dia);
        setFormato(res.formato);
        setUltimaExecucao(res.ultimaExecucao);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    try {
      const res = await api.patch<{
        ativo: boolean;
        frequencia: 'SEMANAL' | 'MENSAL';
        dia: number;
        formato: 'pdf' | 'png';
        ultimaExecucao: string | null;
      }>('/api/escalas/agendamento-exportacao', {
        ativo,
        frequencia,
        dia,
        formato,
      });
      setUltimaExecucao(res.ultimaExecucao);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              Exportação Automática de Escalas
            </h2>
            <p className="text-sm text-gray-500">
              Gera automaticamente os arquivos das escalas do mês e notifica os líderes (In-App e Push) com link para download.
            </p>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={ativo}
            disabled={loading}
            onChange={(e) => setAtivo(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 accent-brand"
          />
          Ativar
        </label>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Frequência
          </label>
          <select
            value={frequencia}
            disabled={loading || !ativo}
            onChange={(e) => {
              const f = e.target.value as 'SEMANAL' | 'MENSAL';
              setFrequencia(f);
              setDia(1);
            }}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
          >
            <option value="SEMANAL">Semanal</option>
            <option value="MENSAL">Mensal</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            {frequencia === 'SEMANAL' ? 'Dia da semana' : 'Dia do mês'}
          </label>
          {frequencia === 'SEMANAL' ? (
            <select
              value={dia}
              disabled={loading || !ativo}
              onChange={(e) => setDia(Number(e.target.value))}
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
          ) : (
            <input
              type="number"
              min={1}
              max={28}
              value={dia}
              disabled={loading || !ativo}
              onChange={(e) => setDia(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
            />
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Formato do arquivo
          </label>
          <select
            value={formato}
            disabled={loading || !ativo}
            onChange={(e) => setFormato(e.target.value as 'pdf' | 'png')}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
          >
            <option value="pdf">PDF</option>
            <option value="png">PNG (Imagem)</option>
          </select>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <span className="text-xs text-gray-500">
          {ultimaExecucao
            ? `Última execução: ${new Date(ultimaExecucao).toLocaleString('pt-BR')}`
            : 'Nenhuma execução automática registrada ainda.'}
        </span>
        <div className="flex items-center gap-3">
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              Agendamento salvo
            </span>
          )}
          <button
            type="button"
            disabled={loading || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar agendamento
          </button>
        </div>
      </div>
    </div>
  );
}
