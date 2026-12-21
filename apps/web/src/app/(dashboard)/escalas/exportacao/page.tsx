'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Loader2 } from 'lucide-react';
import { useEscalas } from '@/hooks/use-escalas';
import { useExport } from '@/hooks/use-export';
import { ExportField, ExportShell } from '@/components/app/export-shell';
import { toExportDateValue } from '@/lib/export-formatters';
import { api } from '@/lib/api';

const ALL_FIELDS: ExportField[] = [
  { key: 'ministerio', label: 'Ministério', type: 'text' },
  { key: 'mes', label: 'Mês', type: 'text' },
  { key: 'ano', label: 'Ano', type: 'number' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'dias', label: 'Nº de dias', type: 'number' },
  { key: 'observacoes', label: 'Observações', type: 'text' },
  { key: 'createdAt', label: 'Criado em', type: 'date' },
];

const STATUS_LABEL: Record<string, string> = {
  RASCUNHO: 'Rascunho',
  PUBLICADA: 'Publicada',
  ENCERRADA: 'Encerrada',
};

const MESES = [
  '',
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export default function EscalasExportacaoPage() {
  const { escalas, loading } = useEscalas();
  const [schedAtivo, setSchedAtivo] = useState(false);
  const [schedFreq, setSchedFreq] = useState<'SEMANAL' | 'MENSAL'>('SEMANAL');
  const [schedDia, setSchedDia] = useState(1);
  const [schedFormato, setSchedFormato] = useState<'pdf' | 'png'>('pdf');
  const [schedUltimaExec, setSchedUltimaExec] = useState<string | null>(null);
  const [schedLoading, setSchedLoading] = useState(true);
  const [schedSaving, setSchedSaving] = useState(false);
  const [schedSaved, setSchedSaved] = useState(false);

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
        setSchedAtivo(res.ativo);
        setSchedFreq(res.frequencia);
        setSchedDia(res.dia);
        setSchedFormato(res.formato);
        setSchedUltimaExec(res.ultimaExecucao);
      })
      .catch(() => undefined)
      .finally(() => setSchedLoading(false));
  }, []);

  async function handleSaveSchedule() {
    setSchedSaving(true);
    setSchedSaved(false);
    try {
      const res = await api.patch<{
        ativo: boolean;
        frequencia: 'SEMANAL' | 'MENSAL';
        dia: number;
        formato: 'pdf' | 'png';
        ultimaExecucao: string | null;
      }>('/api/escalas/agendamento-exportacao', {
        ativo: schedAtivo,
        frequencia: schedFreq,
        dia: schedDia,
        formato: schedFormato,
      });
      setSchedUltimaExec(res.ultimaExecucao);
      setSchedSaved(true);
    } finally {
      setSchedSaving(false);
    }
  }

  const exportHook = useExport(
    ALL_FIELDS,
    escalas,
    'escalas',
    (e, f) => {
      if (f.key === 'ministerio') return e.ministerio?.nome ?? '';
      if (f.key === 'mes') return MESES[e.mes] ?? String(e.mes);
      if (f.key === 'ano') {
        const year = Number(e.ano);
        return { csv: String(year), xlsx: year };
      }
      if (f.key === 'status') return STATUS_LABEL[e.status] ?? e.status;
      if (f.key === 'dias') {
        const days = Number(e._count?.dias ?? e.dias?.length ?? 0);
        return { csv: String(days), xlsx: days };
      }
      if (f.key === 'observacoes') return e.observacoes ?? '';
      if (f.key === 'createdAt') {
        return toExportDateValue(e.createdAt, 'timestamp');
      }
      return '';
    },
    { sheetName: 'Escalas' },
  );

  return (
    <div className="space-y-6">
      <ExportShell
        title="Exportação de Escalas"
        description="Selecione os campos e baixe a lista de escalas em CSV ou Excel (.xlsx)."
        fields={ALL_FIELDS}
        loading={loading}
        totalItems={escalas.length}
        selectedFields={exportHook.selectedFields}
        onToggleField={exportHook.toggleField}
        onSelectAll={exportHook.selectAll}
        onClear={exportHook.clearAll}
        format={exportHook.format}
        onFormatChange={exportHook.setFormat}
        exporting={exportHook.exporting}
        onExport={exportHook.handleExport}
        error={exportHook.error}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Agendamento Automático de Escalas
              </h2>
              <p className="text-sm text-slate-500">
                Gera automaticamente os arquivos das escalas do mês e notifica os líderes (In-App e Push) com link para download.
              </p>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={schedAtivo}
              disabled={schedLoading}
              onChange={(e) => setSchedAtivo(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Ativar
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Frequência
            </label>
            <select
              value={schedFreq}
              disabled={schedLoading || !schedAtivo}
              onChange={(e) => {
                const f = e.target.value as 'SEMANAL' | 'MENSAL';
                setSchedFreq(f);
                setSchedDia(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            >
              <option value="SEMANAL">Semanal</option>
              <option value="MENSAL">Mensal</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {schedFreq === 'SEMANAL' ? 'Dia da semana' : 'Dia do mês'}
            </label>
            {schedFreq === 'SEMANAL' ? (
              <select
                value={schedDia}
                disabled={schedLoading || !schedAtivo}
                onChange={(e) => setSchedDia(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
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
                value={schedDia}
                disabled={schedLoading || !schedAtivo}
                onChange={(e) => setSchedDia(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Formato do arquivo
            </label>
            <select
              value={schedFormato}
              disabled={schedLoading || !schedAtivo}
              onChange={(e) => setSchedFormato(e.target.value as 'pdf' | 'png')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            >
              <option value="pdf">PDF</option>
              <option value="png">PNG (Imagem)</option>
            </select>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="text-xs text-slate-500">
            {schedUltimaExec
              ? `Última execução: ${new Date(schedUltimaExec).toLocaleString('pt-BR')}`
              : 'Nenhuma execução automática registrada ainda.'}
          </span>
          <div className="flex items-center gap-3">
            {schedSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
                Agendamento salvo
              </span>
            )}
            <button
              type="button"
              disabled={schedLoading || schedSaving}
              onClick={handleSaveSchedule}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {schedSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar agendamento
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
