import { Injectable } from '@nestjs/common';
import { StatusMembro } from '@prisma/client';
import { createHash } from 'node:crypto';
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
import type {
  MembrosDocumentInput,
  MembrosExportResult,
  MembrosRenderOptions,
} from './membros-document.types';

const STATUS_LABELS: Record<StatusMembro, { label: string; cls: string }> = {
  ATIVO: { label: 'Ativo', cls: 'mem-badge-active' },
  VISITANTE: { label: 'Visitante', cls: 'mem-badge-visitor' },
  TRANSFERIDO: { label: 'Transferido', cls: 'mem-badge-congregated' },
  INATIVO: { label: 'Inativo', cls: 'mem-badge-inactive' },
};

const MESES_LABELS: Record<string, string> = {
  '1': 'Janeiro',
  '2': 'Fevereiro',
  '3': 'Março',
  '4': 'Abril',
  '5': 'Maio',
  '6': 'Junho',
  '7': 'Julho',
  '8': 'Agosto',
  '9': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

const MINISTRY_ROLE_LABELS: Record<string, string> = {
  LIDER: 'Líder',
  CO_LIDER: 'Co-líder',
  MEMBRO: 'Membro',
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

function formatBirthDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const parsed = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(parsed.getTime())) return '—';
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const year = parsed.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function renderMembrosStyles(): string {
  return `<style>
    @page { size: A4 landscape; margin: 8mm 8mm 12mm 8mm; }
    .mem-pdf-document { width: 100%; box-sizing: border-box; background: #fff; }
    .mem-pdf-document .document-header { margin-bottom: 3.5mm; }
    .mem-pdf-document .header-period { display: none; }
    .mem-kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2.5mm; margin-bottom: 3.5mm; break-inside: avoid; page-break-inside: avoid; }
    .mem-kpi-card { border: 0.25mm solid #cbd5e1; border-radius: 1.6mm; padding: 2.2mm 2.8mm; background: #f8fafc; }
    .mem-kpi-card span { display: block; font-size: 6.7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.2px; color: #475569; }
    .mem-kpi-card strong { display: block; margin-top: 0.8mm; font-size: 12.5pt; font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; }
    .mem-filters { display: flex; flex-wrap: wrap; gap: 2mm; margin-bottom: 3.5mm; }
    .mem-filter-chip { padding: 0.8mm 2.2mm; border-radius: 999px; background: #f1f5f9; border: 0.2mm solid #cbd5e1; font-size: 7pt; color: #334155; font-weight: 600; }
    .mem-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 7.4pt; line-height: 1.25; }
    .mem-table thead { display: table-header-group; }
    .mem-table th { background: #f1f5f9; color: #334155; font-size: 6.6pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.25px; padding: 1.8mm 2mm; border: 0.25mm solid #cbd5e1; text-align: left; }
    .mem-table td { padding: 1.6mm 2mm; border: 0.22mm solid #e2e8f0; vertical-align: middle; overflow-wrap: anywhere; color: #0f172a; }
    .mem-table tbody tr { break-inside: avoid; page-break-inside: avoid; }
    .mem-table tbody tr:nth-child(even) td { background: #f8fafc; }
    .mem-center { text-align: center !important; }
    .mem-badge { display: inline-block; padding: 0.5mm 1.8mm; border-radius: 999px; font-size: 6.3pt; font-weight: 700; white-space: nowrap; }
    .mem-badge-active { background: #d1fae5; color: #047857; }
    .mem-badge-visitor { background: #e0f2fe; color: #0369a1; }
    .mem-badge-congregated { background: #fef3c7; color: #b45309; }
    .mem-badge-inactive { background: #f1f5f9; color: #475569; }
    .mem-muted { color: #64748b; font-size: 6.8pt; }
  </style>`;
}

export function renderMembrosPdfHtml(
  input: MembrosDocumentInput,
  _lookupLabsLogoDataUri?: string | null,
): string {
  const title = 'Listagem Oficial de Membros';
  const subtitle = input.isAdminOrStaff
    ? 'Relatório operacional de secretaria e cuidado pastoral'
    : 'Relatório de membros sob sua liderança ministerial';

  const filterChips: string[] = [];
  if (input.filters.nome?.trim()) {
    filterChips.push(`Busca: ${input.filters.nome.trim()}`);
  }
  if (input.filters.status) {
    filterChips.push(`Status: ${STATUS_LABELS[input.filters.status]?.label ?? input.filters.status}`);
  }
  if (input.filters.ministerioNome?.trim()) {
    filterChips.push(`Ministério: ${input.filters.ministerioNome.trim()}`);
  }
  if (input.filters.aniversarioMes) {
    const mesLabel = MESES_LABELS[input.filters.aniversarioMes] ?? input.filters.aniversarioMes;
    filterChips.push(`Aniversariantes: ${mesLabel}`);
  }
  if (input.filters.semTelefone) {
    filterChips.push('Sem telefone');
  }
  if (input.filters.tags?.trim()) {
    filterChips.push(`Tags: ${input.filters.tags.trim()}`);
  }
  if (input.filters.ordenacao === 'dataNascimento') {
    filterChips.push('Ordenação: Aniversário');
  }

  const filtersHtml =
    filterChips.length > 0
      ? `<div class="mem-filters">${filterChips
          .map((chip) => `<span class="mem-filter-chip">${escapeHtml(chip)}</span>`)
          .join('')}</div>`
      : '';

  const kpiCards = [
    { label: 'Total Listado', value: String(input.summary.total) },
    { label: 'Membros Ativos', value: String(input.summary.ativos) },
    { label: 'Com Ministério', value: String(input.summary.comMinisterio) },
    { label: 'Aniversariantes (Mês)', value: String(input.summary.aniversariantes) },
    { label: 'Sem Telefone', value: String(input.summary.semTelefone) },
  ];

  const kpisHtml = `<section class="mem-kpi-grid">
    ${kpiCards
      .map(
        (card) => `<div class="mem-kpi-card">
          <span>${escapeHtml(card.label)}</span>
          <strong>${escapeHtml(card.value)}</strong>
        </div>`,
      )
      .join('')}
  </section>`;

  const rowsHtml =
    input.membros.length === 0
      ? `<tr><td colspan="6" class="mem-center">Nenhum membro encontrado para os filtros aplicados.</td></tr>`
      : input.membros
          .map((membro) => {
            const st = STATUS_LABELS[membro.status] ?? STATUS_LABELS.ATIVO;
            const ministeriosLabel =
              membro.ministerios.length > 0
                ? membro.ministerios
                    .slice(0, 3)
                    .map((min) => `${min.nome} (${MINISTRY_ROLE_LABELS[min.role] ?? min.role})`)
                    .join(', ')
                : '—';
            const tagsLabel = membro.tags.length > 0 ? membro.tags.join(', ') : '';
            const extraInfo = [ministeriosLabel !== '—' ? ministeriosLabel : '', tagsLabel ? `Tags: ${tagsLabel}` : '']
              .filter(Boolean)
              .join(' · ') || '—';

            return `<tr>
              <td><strong>${escapeHtml(membro.nome)}</strong></td>
              <td class="mem-center"><span class="mem-badge ${st.cls}">${escapeHtml(st.label)}</span></td>
              <td>${escapeHtml(membro.whatsapp || '—')}</td>
              <td>${escapeHtml(membro.email || '—')}</td>
              <td class="mem-center">${escapeHtml(formatBirthDate(membro.dataNascimento))}</td>
              <td>${escapeHtml(extraInfo)}</td>
            </tr>`;
          })
          .join('');

  return `<main class="mem-pdf-document">
    ${renderDocumentHeader(title, subtitle, input, _lookupLabsLogoDataUri, {
      includeBrand: false,
      issuedAt: input.issuedAt,
    })}
    ${filtersHtml}
    ${kpisHtml}
    <table class="mem-table">
      <thead>
        <tr>
          <th style="width: 24%;">Nome</th>
          <th style="width: 10%;" class="mem-center">Status</th>
          <th style="width: 14%;">WhatsApp</th>
          <th style="width: 20%;">E-mail</th>
          <th style="width: 10%;" class="mem-center">Nascimento</th>
          <th style="width: 22%;">Ministérios / Tags</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </main>`;
}

@Injectable()
export class MembrosDocumentRendererService {
  constructor(
    private readonly chromiumRenderer: ChromiumRendererService,
    private readonly documentCache: DocumentCacheService,
    private readonly tenantLogo: TenantLogoService,
  ) {}

  buildEtag(input: MembrosDocumentInput): string {
    const payload = JSON.stringify({
      v: 'membros-pdf-v1',
      tenantId: input.tenantId,
      organizationName: input.organizationName,
      logoUrl: input.logoUrl ?? null,
      isAdminOrStaff: input.isAdminOrStaff,
      filters: input.filters,
      summary: input.summary,
      membros: input.membros,
    });
    return `"${createHash('sha256').update(payload).digest('hex').slice(0, 24)}"`;
  }

  async renderPdf(
    input: MembrosDocumentInput,
    options?: MembrosRenderOptions,
  ): Promise<MembrosExportResult> {
    const startedAt = performance.now();
    const rssBeforeMiB = toMiB(process.memoryUsage().rss);
    const etag = this.buildEtag(input);
    const cached = this.documentCache.get(etag);

    if (this.documentCache.isNotModified(options?.ifNoneMatch, etag)) {
      return {
        kind: 'not-modified',
        etag,
        pageCount: cached?.pageCount ?? 1,
        notModified: true,
      };
    }

    if (cached && cached.kind !== 'batch') {
      const totalMs = Math.round(performance.now() - startedAt);
      this.chromiumRenderer.logCacheHitMetrics({
        eventName: 'membros_export',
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
        eventName: 'membros_export',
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
        const resolvedInput: MembrosDocumentInput = {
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
          const membrosStyles = renderMembrosStyles();
          const head = `<meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';" />${baseStyles}${membrosStyles}`;
          const body = renderMembrosPdfHtml(resolvedInput, lookupLabsLogoDataUri);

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
          const dateKey = formatIssuedDateKey(resolvedInput.issuedAt);
          const result: RenderedDocument = {
            kind: 'single',
            buffer,
            mimeType: 'application/pdf',
            fileName: `membros-${dateKey}.pdf`,
            pageCount: pdfPageCount,
            etag: responseEtag,
          };

          if (shouldCacheResult) {
            this.documentCache.set(etag, result, buffer.byteLength);
          }

          this.chromiumRenderer.logRenderMetrics({
            eventName: 'membros_export',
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
