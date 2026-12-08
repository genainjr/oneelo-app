import { Injectable } from '@nestjs/common';
import {
  FrequenciaGrupo,
  GroupTerminology,
  PerfilGrupo,
  StatusGrupo,
} from '@prisma/client';
import { performance } from 'node:perf_hooks';
import type { Browser } from 'playwright';
import {
  CHROMIUM_LOW_MEMORY_ARGS,
  ChromiumRendererService,
  countPdfPagesFromBuffer,
  DocumentCacheService,
  escapeHtml,
  ExportServiceUnavailableException,
  renderBaseDocumentStyles,
  renderDocumentHeader,
  renderPdfFooterTemplate,
  TenantLogoService,
  toMiB,
  type RenderedDocument,
} from '../../../common/export';
import type { WeeklyReportStatus } from '../dto/filter-grupos.dto';
import type {
  GruposDocumentInput,
  GruposExportResult,
  GruposRenderOptions,
} from './grupos-document.types';

const TERMINOLOGY_LABELS: Record<
  GroupTerminology,
  {
    plural: string;
    activePlural: string;
    unassignedLabel: string;
    slug: string;
  }
> = {
  GRUPOS_CRESCIMENTO: {
    plural: 'Grupos de Crescimento',
    activePlural: 'Grupos Ativos',
    unassignedLabel: 'Sem Grupo',
    slug: 'grupos-crescimento',
  },
  PEQUENOS_GRUPOS: {
    plural: 'Pequenos Grupos',
    activePlural: 'Pequenos Grupos Ativos',
    unassignedLabel: 'Sem Grupo',
    slug: 'pequenos-grupos',
  },
  CELULAS: {
    plural: 'Células',
    activePlural: 'Células Ativas',
    unassignedLabel: 'Sem Célula',
    slug: 'celulas',
  },
};

const WEEKDAY_NAMES: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
};

const PERFIL_LABELS: Record<PerfilGrupo, string> = {
  MISTO: 'Geral',
  CASAIS: 'Casais',
  JOVENS: 'Jovens',
  ADOLESCENTES: 'Adolescentes',
  MULHERES: 'Mulheres',
  HOMENS: 'Homens',
  SENIOR: 'Idosos (60+)',
};

const FREQUENCIA_LABELS: Record<FrequenciaGrupo, string> = {
  SEMANAL: 'Semanal',
  QUINZENAL: 'Quinzenal',
  MENSAL: 'Mensal',
  SOB_DEMANDA: 'Sob demanda',
};

const STATUS_LABELS: Record<StatusGrupo, { label: string; cls: string }> = {
  ATIVO: { label: 'Ativo', cls: 'grp-badge-active' },
  EM_PAUSA: { label: 'Em pausa', cls: 'grp-badge-paused' },
  ENCERRADO: { label: 'Encerrado', cls: 'grp-badge-closed' },
};

const REPORT_LABELS: Record<WeeklyReportStatus, { label: string; cls: string }> = {
  ENTREGUE: { label: 'Entregue', cls: 'grp-badge-active' },
  AGUARDANDO_DIA: { label: 'Aguardando', cls: 'grp-badge-waiting' },
  PENDENTE: { label: 'Pendente', cls: 'grp-badge-pending' },
  NAO_APLICAVEL: { label: 'N/A', cls: 'grp-badge-closed' },
};

function formatIssuedDateKey(date: Date | string | null | undefined): string {
  const parsed = date ? (typeof date === 'string' ? new Date(date) : date) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(safeDate);
}

export function renderGruposStyles(): string {
  return `<style>
    @page { size: A4 landscape; margin: 8mm 8mm 12mm 8mm; }
    .grp-pdf-document { width: 100%; box-sizing: border-box; background: #fff; }
    .grp-pdf-document .document-header { margin-bottom: 3.5mm; }
    .grp-pdf-document .header-period { display: none; }
    .grp-kpi-grid { display: grid; gap: 2.5mm; margin-bottom: 4mm; break-inside: avoid; page-break-inside: avoid; }
    .grp-kpi-grid--5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .grp-kpi-grid--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .grp-kpi-card { border: 0.25mm solid #cbd5e1; border-radius: 1.6mm; padding: 2.4mm 2.8mm; background: #f8fafc; }
    .grp-kpi-card span { display: block; font-size: 6.8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.2px; color: #475569; }
    .grp-kpi-card strong { display: block; margin-top: 1mm; font-size: 13pt; font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; }
    .grp-kpi-card small { display: block; margin-top: 0.6mm; font-size: 6.4pt; color: #64748b; }
    .grp-filters { display: flex; flex-wrap: wrap; gap: 2mm; margin-bottom: 3.5mm; }
    .grp-filter-chip { padding: 0.8mm 2.2mm; border-radius: 999px; background: #f1f5f9; border: 0.2mm solid #cbd5e1; font-size: 7pt; color: #334155; font-weight: 600; }
    .grp-section-title { margin: 0 0 2mm; font-size: 8.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.25px; color: #1e293b; break-after: avoid-page; page-break-after: avoid; }
    .grp-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 7.5pt; line-height: 1.25; }
    .grp-table thead { display: table-header-group; }
    .grp-table th { background: #f1f5f9; color: #334155; font-size: 6.7pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.25px; padding: 1.8mm 2mm; border: 0.25mm solid #cbd5e1; text-align: left; }
    .grp-table td { padding: 1.7mm 2mm; border: 0.22mm solid #e2e8f0; vertical-align: middle; overflow-wrap: anywhere; color: #0f172a; }
    .grp-table tbody tr { break-inside: avoid; page-break-inside: avoid; }
    .grp-table tbody tr:nth-child(even) td { background: #f8fafc; }
    .grp-center { text-align: center !important; }
    .grp-badge { display: inline-block; padding: 0.5mm 1.8mm; border-radius: 999px; font-size: 6.4pt; font-weight: 700; white-space: nowrap; }
    .grp-badge-active { background: #d1fae5; color: #047857; }
    .grp-badge-paused { background: #fef3c7; color: #b45309; }
    .grp-badge-closed { background: #f1f5f9; color: #475569; }
    .grp-badge-waiting { background: #e0f2fe; color: #0369a1; }
    .grp-badge-pending { background: #ffe4e6; color: #be123c; }
    .grp-alerts-box { margin-top: 4.5mm; break-inside: avoid; page-break-inside: avoid; }
  </style>`;
}

export function renderGruposPdfHtml(
  input: GruposDocumentInput,
  lookupLabsLogoDataUri?: string | null,
): string {
  const labels = TERMINOLOGY_LABELS[input.groupTerminology] ?? TERMINOLOGY_LABELS.GRUPOS_CRESCIMENTO;
  const title = `Saúde — ${labels.plural}`;
  const subtitle = input.isAdminOrStaff
    ? 'Panorama geral dos grupos, frequência e cuidado pastoral'
    : 'Panorama dos grupos sob sua liderança';

  const filterChips: string[] = [];
  if (input.filters.search?.trim()) {
    filterChips.push(`Busca: ${input.filters.search.trim()}`);
  }
  if (input.filters.perfil) {
    filterChips.push(`Perfil: ${PERFIL_LABELS[input.filters.perfil] ?? input.filters.perfil}`);
  }
  if (input.filters.onlyMyGroups) {
    filterChips.push('Somente meus grupos');
  }

  const filtersHtml =
    filterChips.length > 0
      ? `<div class="grp-filters">${filterChips
          .map((chip) => `<span class="grp-filter-chip">${escapeHtml(chip)}</span>`)
          .join('')}</div>`
      : '';

  const avgAttendance =
    input.summary.mediaPresencaSemana !== null &&
    input.summary.mediaPresencaSemana !== undefined
      ? `${input.summary.mediaPresencaSemana}%`
      : '—';

  const kpiCards = [
    {
      label: labels.activePlural,
      value: String(input.summary.gruposAtivos),
      desc: input.isAdminOrStaff ? 'Em atividade na igreja' : 'Sob sua liderança ativa',
    },
    {
      label: 'Presença (30d)',
      value: avgAttendance,
      desc: 'Média nos últimos 30 dias',
    },
    {
      label: 'Visitantes (30d)',
      value: String(input.summary.visitantesSemana),
      desc: 'Registrados nos últimos 30 dias',
    },
    {
      label: 'Pendências',
      value: String(input.summary.relatoriosPendentes),
      desc: 'Conforme frequência do grupo',
    },
    ...(input.isAdminOrStaff
      ? [
          {
            label: labels.unassignedLabel,
            value: String(input.summary.membrosSemGrupo),
            desc: 'Ativos sem vínculo em grupo ativo',
          },
        ]
      : []),
  ];

  const kpisHtml = `<section class="grp-kpi-grid ${
    input.isAdminOrStaff ? 'grp-kpi-grid--5' : 'grp-kpi-grid--4'
  }">
    ${kpiCards
      .map(
        (card) => `<div class="grp-kpi-card">
          <span>${escapeHtml(card.label)}</span>
          <strong>${escapeHtml(card.value)}</strong>
          <small>${escapeHtml(card.desc)}</small>
        </div>`,
      )
      .join('')}
  </section>`;

  const groupRowsHtml =
    input.groups.length === 0
      ? `<tr><td colspan="8" class="grp-center">Nenhum grupo encontrado para os filtros aplicados.</td></tr>`
      : input.groups
          .map((g) => {
            const st = STATUS_LABELS[g.status] ?? STATUS_LABELS.ATIVO;
            const rep = REPORT_LABELS[g.weeklyReportStatus] ?? REPORT_LABELS.NAO_APLICAVEL;
            const perfisLabel =
              (g.perfis ?? [])
                .filter((p) => p !== 'MISTO')
                .map((p) => PERFIL_LABELS[p] ?? p)
                .join(', ') || 'Geral';
            const freqLabel = FREQUENCIA_LABELS[g.frequencia] ?? 'Semanal';
            const dayTime =
              g.diaSemana !== null && g.diaSemana !== undefined
                ? `${WEEKDAY_NAMES[g.diaSemana] ?? ''}${g.horario ? ` · ${g.horario}` : ''}`
                : g.horario || 'Horário flexível';
            const localLabel = [g.bairro, g.cidade].filter(Boolean).join(' · ') || '—';
            const leadersLabel =
              g.leaders.length > 0
                ? g.leaders
                    .map(
                      (l) =>
                        `${l.role === 'LEADER' ? 'Líder' : 'Co-líder'}: ${l.nome}`,
                    )
                    .join(', ')
                : '—';

            return `<tr>
              <td><strong>${escapeHtml(g.nome)}</strong></td>
              <td class="grp-center"><span class="grp-badge ${st.cls}">${escapeHtml(st.label)}</span></td>
              <td>${escapeHtml(perfisLabel)}</td>
              <td>${escapeHtml(`${freqLabel} · ${dayTime}`)}</td>
              <td>${escapeHtml(localLabel)}</td>
              <td>${escapeHtml(leadersLabel)}</td>
              <td class="grp-center"><strong>${g.activeMembersCount}</strong></td>
              <td class="grp-center"><span class="grp-badge ${rep.cls}">${escapeHtml(rep.label)}</span></td>
            </tr>`;
          })
          .join('');

  const alertsHtml =
    input.alertasAusencia.length > 0
      ? `<section class="grp-alerts-box">
          <h2 class="grp-section-title">Alertas de Cuidado Pastoral (3+ faltas seguidas · ${input.alertasAusencia.length})</h2>
          <table class="grp-table">
            <colgroup>
              <col style="width:42%" />
              <col style="width:40%" />
              <col style="width:18%" />
            </colgroup>
            <thead>
              <tr>
                <th>Membro</th>
                <th>Grupo</th>
                <th class="grp-center">Faltas seguidas</th>
              </tr>
            </thead>
            <tbody>
              ${input.alertasAusencia
                .map(
                  (a) => `<tr>
                    <td><strong>${escapeHtml(a.membroNome)}</strong></td>
                    <td>${escapeHtml(a.grupoNome)}</td>
                    <td class="grp-center"><span class="grp-badge grp-badge-pending">${a.faltasSeguidas}x</span></td>
                  </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </section>`
      : '';

  return `<div class="grp-pdf-document">
    ${renderDocumentHeader(title, subtitle, input, lookupLabsLogoDataUri, {
      includeBrand: false,
      issuedAt: input.issuedAt,
    })}
    ${filtersHtml}
    ${kpisHtml}
    <main>
      <h2 class="grp-section-title">Detalhamento (${input.groups.length})</h2>
      <table class="grp-table">
        <colgroup>
          <col style="width:16%" />
          <col style="width:8%" />
          <col style="width:11%" />
          <col style="width:18%" />
          <col style="width:14%" />
          <col style="width:18%" />
          <col style="width:6%" />
          <col style="width:9%" />
        </colgroup>
        <thead>
          <tr>
            <th>Nome</th>
            <th class="grp-center">Status</th>
            <th>Perfil</th>
            <th>Agenda</th>
            <th>Localidade</th>
            <th>Liderança</th>
            <th class="grp-center">Membros</th>
            <th class="grp-center">Relatório</th>
          </tr>
        </thead>
        <tbody>
          ${groupRowsHtml}
        </tbody>
      </table>
      ${alertsHtml}
    </main>
  </div>`;
}

@Injectable()
export class GruposDocumentRendererService {
  constructor(
    private readonly chromiumRenderer: ChromiumRendererService = new ChromiumRendererService(),
    private readonly documentCache: DocumentCacheService = new DocumentCacheService(),
    private readonly tenantLogo: TenantLogoService = new TenantLogoService(),
  ) {}

  setLimitsForTesting(limits: {
    maxQueueWaiting?: number;
    renderTimeoutMs?: number;
    maxCacheBytes?: number;
  }) {
    this.chromiumRenderer.setLimitsForTesting(limits);
    this.documentCache.setLimitsForTesting(limits);
  }

  computeEtag(input: GruposDocumentInput): string {
    return this.documentCache.computeEtag({
      v: 'grupos-v2',
      tenantId: input.tenantId,
      issuedDateKey: formatIssuedDateKey(input.issuedAt),
      organizationName: input.organizationName,
      logoUrl: input.logoUrl ?? null,
      groupTerminology: input.groupTerminology,
      isAdminOrStaff: input.isAdminOrStaff,
      filters: input.filters,
      summary: input.summary,
      groups: input.groups,
      alertasAusencia: input.alertasAusencia,
    });
  }

  async renderPdf(
    input: GruposDocumentInput,
    options?: GruposRenderOptions,
  ): Promise<GruposExportResult> {
    const startedAt = performance.now();
    const rssBeforeMiB = toMiB(process.memoryUsage().rss);
    const etag = this.computeEtag(input);
    const cached = this.documentCache.get(etag);

    if (this.documentCache.isNotModified(options?.ifNoneMatch, etag)) {
      const pageCount = cached?.pageCount ?? 1;
      const totalMs = Math.round(performance.now() - startedAt);
      this.chromiumRenderer.logCacheHitMetrics({
        eventName: 'grupos_export',
        format: 'pdf',
        page: 1,
        pageCount,
        queryMs: options?.queryMs ?? 0,
        totalMs,
        bufferBytes: 0,
        rssBeforeMiB,
        cache: 'etag',
      });
      return {
        kind: 'not-modified',
        etag,
        pageCount,
        notModified: true,
      };
    }

    if (cached && cached.kind !== 'batch') {
      const totalMs = Math.round(performance.now() - startedAt);
      this.chromiumRenderer.logCacheHitMetrics({
        eventName: 'grupos_export',
        format: 'pdf',
        page: 1,
        pageCount: cached.pageCount,
        queryMs: options?.queryMs ?? 0,
        totalMs,
        bufferBytes: cached.buffer.byteLength,
        rssBeforeMiB,
        cache: 'hit',
      });
      return cached;
    }

    return this.chromiumRenderer.runSerialRender(
      {
        eventName: 'grupos_export',
        format: 'pdf',
        pageSelection: 1,
        queryMs: options?.queryMs ?? 0,
      },
      async (browser: Browser, markLaunchMs: () => number) => {
        const cachedAfterQueue = this.documentCache.get(etag);
        if (cachedAfterQueue && cachedAfterQueue.kind !== 'batch') {
          return cachedAfterQueue;
        }

        const resolvedLogoDataUri = await this.tenantLogo.resolveTenantLogoDataUri(input.logoUrl);
        const lookupLabsLogoDataUri = this.tenantLogo.getLookupLabsLogoDataUri();
        const shouldCacheResult = !input.logoUrl?.trim() || resolvedLogoDataUri !== null;
        const resolvedInput: GruposDocumentInput = {
          ...input,
          logoUrl: resolvedLogoDataUri,
        };

        const launchMs = markLaunchMs();
        const renderStart = performance.now();
        const page = await browser.newPage({
          viewport: { width: 1123, height: 794 },
          deviceScaleFactor: 1,
        });

        try {
          const baseStyles = renderBaseDocumentStyles();
          const gruposStyles = renderGruposStyles();
          const head = `<meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';" />${baseStyles}${gruposStyles}`;
          const body = renderGruposPdfHtml(resolvedInput, lookupLabsLogoDataUri);

          await page.setContent(
            `<!doctype html><html lang="pt-BR"><head>${head}</head><body>${body}</body></html>`,
            { waitUntil: 'domcontentloaded' },
          );
          await this.chromiumRenderer.waitForImages(page);

          const buffer = await page.pdf({
            format: 'A4',
            landscape: true,
            printBackground: true,
            preferCSSPageSize: true,
            displayHeaderFooter: true,
            headerTemplate: '<div></div>',
            footerTemplate: renderPdfFooterTemplate(lookupLabsLogoDataUri, {
              showPageNumbers: true,
            }),
            margin: { top: '8mm', right: '8mm', bottom: '12mm', left: '8mm' },
          });

          const pdfPageCount = countPdfPagesFromBuffer(buffer);
          const renderMs = Math.round(performance.now() - renderStart);
          const responseEtag = shouldCacheResult ? etag : undefined;
          const labels =
            TERMINOLOGY_LABELS[resolvedInput.groupTerminology] ??
            TERMINOLOGY_LABELS.GRUPOS_CRESCIMENTO;
          const dateKey = formatIssuedDateKey(resolvedInput.issuedAt);
          const result: RenderedDocument = {
            kind: 'single',
            buffer,
            mimeType: 'application/pdf',
            fileName: `saude-${labels.slug}-${dateKey}.pdf`,
            pageCount: pdfPageCount,
            etag: responseEtag,
          };

          if (shouldCacheResult) {
            this.documentCache.set(etag, result, buffer.byteLength);
          }

          this.chromiumRenderer.logRenderMetrics({
            eventName: 'grupos_export',
            format: 'pdf',
            page: 1,
            pageCount: pdfPageCount,
            queryMs: options?.queryMs ?? 0,
            launchMs,
            renderMs,
            totalMs: Math.round(performance.now() - startedAt),
            bufferBytes: buffer.byteLength,
            rssBeforeMiB,
          });

          return result;
        } finally {
          await page.close().catch(() => undefined);
        }
      },
    );
  }
}

export { CHROMIUM_LOW_MEMORY_ARGS, ExportServiceUnavailableException };
