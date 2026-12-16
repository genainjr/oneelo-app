import { Injectable } from '@nestjs/common';
import {
  ChromiumRendererService,
  TenantLogoService,
  escapeHtml,
  renderPdfFooterTemplate,
} from '../../common/export';
import {
  CONTRACT_CLAUSES,
  CONTRACT_PROVIDER_INFO,
} from './billing-contract.constants';
import type { ContractDocumentPreview } from './billing.service';

function formatPtBrDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Pendente de aceite eletrônico';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

function formatPtBrDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (dateOnly) {
    return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

@Injectable()
export class BillingContractPdfService {
  constructor(
    private readonly chromiumRenderer: ChromiumRendererService,
    private readonly tenantLogoService: TenantLogoService,
  ) {}

  async generateContractPdf(
    preview: ContractDocumentPreview,
  ): Promise<Buffer> {
    const lookupLabsLogoDataUri =
      await this.tenantLogoService.getLookupLabsLogoDataUri();
    const html = this.buildHtml(preview, lookupLabsLogoDataUri);
    const footerTemplate = renderPdfFooterTemplate(lookupLabsLogoDataUri, {
      showPageNumbers: true,
    });

    const rendered = await this.chromiumRenderer.runSerialRender<{
      buffer: Buffer;
      mimeType: 'application/pdf';
      pageCount: number;
    }>(
      {
        format: 'pdf',
        pageSelection: 'todas',
        eventName: 'billing.contract.pdf',
      },
      async (browser) => {
        const page = await browser.newPage();
        try {
          await page.setContent(html, { waitUntil: 'load' });
          const buffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            displayHeaderFooter: true,
            headerTemplate: '<div></div>',
            footerTemplate,
            margin: {
              top: '16mm',
              bottom: '20mm',
              left: '14mm',
              right: '14mm',
            },
          });
          return {
            buffer: Buffer.from(buffer),
            mimeType: 'application/pdf' as const,
            pageCount: 1,
          };
        } finally {
          await page.close();
        }
      },
    );

    return rendered.buffer;
  }

  private buildHtml(
    preview: ContractDocumentPreview,
    lookupLabsLogoDataUri?: string | null,
  ): string {
    const logoImg = lookupLabsLogoDataUri
      ? `<img src="${escapeHtml(lookupLabsLogoDataUri)}" alt="Lookup Labs" style="width:28px;height:28px;object-fit:contain;" />`
      : '';

    const clausesHtml = CONTRACT_CLAUSES.map(
      (c) => `
        <section class="clause">
          <h3>${escapeHtml(c.number)}. ${escapeHtml(c.title)}</h3>
          ${c.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
        </section>
      `,
    ).join('');

    const acceptanceBlock = preview.acceptance.accepted
      ? `
        <div class="acceptance-grid">
          <div><span>Status:</span><strong>Aceito eletronicamente</strong></div>
          <div><span>ID da Assinatura:</span><strong>${escapeHtml(preview.acceptance.subscriptionId ?? 'N/A')}</strong></div>
          <div><span>Data/Hora do Aceite:</span><strong>${escapeHtml(formatPtBrDateTime(preview.acceptance.acceptedAt))} (BRT)</strong></div>
          <div><span>Responsável:</span><strong>${escapeHtml(preview.acceptance.acceptedByName ?? '—')} (${escapeHtml(preview.acceptance.acceptedByEmail ?? '—')})</strong></div>
          <div><span>Versão do Contrato:</span><strong>${escapeHtml(preview.acceptance.contractVersion)}</strong></div>
          <div><span>IP de Origem:</span><strong>${escapeHtml(preview.acceptance.acceptedIp ?? '—')}</strong></div>
        </div>
      `
      : `
        <p class="pending-note">
          Este documento representa a minuta contratual vigente (versão ${escapeHtml(preview.contractVersion)}) vinculada ao cadastro da igreja. O registro de aceite eletrônico será preenchido automaticamente após a confirmação da assinatura paga.
        </p>
      `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      color: #1e293b;
      font-size: 9.5pt;
      line-height: 1.5;
      margin: 0;
      padding: 0;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #1d4ed8;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-name {
      font-size: 13pt;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.1;
    }
    .brand-sub {
      font-size: 8pt;
      color: #64748b;
    }
    .doc-title {
      text-align: right;
    }
    .doc-title h1 {
      font-size: 10.5pt;
      font-weight: 700;
      color: #1d4ed8;
      margin: 0;
    }
    .doc-title span {
      font-size: 8pt;
      color: #64748b;
    }
    .parties-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
    }
    .party-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 9px 11px;
      background: #f8fafc;
    }
    .party-box h2 {
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1d4ed8;
      margin: 0 0 5px 0;
    }
    .party-box p {
      margin: 2px 0;
      font-size: 8.5pt;
      color: #334155;
    }
    .plan-box {
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      border-radius: 6px;
      padding: 9px 11px;
      margin-bottom: 14px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      font-size: 8.5pt;
    }
    .plan-box span {
      display: block;
      font-size: 7.5pt;
      color: #475569;
    }
    .plan-box strong {
      color: #0f172a;
    }
    .clause {
      margin-bottom: 10px;
      break-inside: avoid;
    }
    .clause h3 {
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 3px 0;
    }
    .clause p {
      margin: 0 0 4px 0;
      text-align: justify;
      color: #334155;
    }
    .acceptance-box {
      margin-top: 14px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      background: #f8fafc;
      break-inside: avoid;
    }
    .acceptance-box h3 {
      font-size: 8.5pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0f172a;
      margin: 0 0 6px 0;
    }
    .acceptance-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 12px;
      font-size: 8.2pt;
    }
    .acceptance-grid span {
      color: #64748b;
      margin-right: 4px;
    }
    .pending-note {
      margin: 0;
      font-size: 8.2pt;
      color: #475569;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div class="brand-row">
      ${logoImg}
      <div>
        <div class="brand-name">One Elo</div>
        <div class="brand-sub">by Lookup Labs</div>
      </div>
    </div>
    <div class="doc-title">
      <h1>CONTRATO DE LICENCIAMENTO DE USO DE SOFTWARE (SaaS)</h1>
      <span>Versão ${escapeHtml(preview.contractVersion)} • Vigente a partir de Dezembro de 2026</span>
    </div>
  </header>

  <section class="parties-grid">
    <div class="party-box">
      <h2>Contratada</h2>
      <p><strong>Nome:</strong> ${escapeHtml(CONTRACT_PROVIDER_INFO.name)}</p>
      <p><strong>CPF:</strong> ${escapeHtml(CONTRACT_PROVIDER_INFO.cpf)}</p>
      <p><strong>Domicílio:</strong> ${escapeHtml(CONTRACT_PROVIDER_INFO.location)}</p>
      <p><strong>Software:</strong> ${escapeHtml(CONTRACT_PROVIDER_INFO.brand)}</p>
    </div>
    <div class="party-box">
      <h2>Contratante</h2>
      <p><strong>Razão Social / Igreja:</strong> ${escapeHtml(preview.contractor.legalName)}</p>
      <p><strong>CNPJ:</strong> ${escapeHtml(preview.contractor.cnpj)}</p>
      <p><strong>Endereço:</strong> ${escapeHtml(preview.contractor.address)}</p>
      <p><strong>Representante Legal:</strong> ${escapeHtml(preview.contractor.representativeName)} (CPF: ${escapeHtml(preview.contractor.representativeCpf)})</p>
      <p><strong>E-mail:</strong> ${escapeHtml(preview.contractor.email)}</p>
    </div>
  </section>

  <section class="plan-box">
    <div><span>Plano Contratado</span><strong>${escapeHtml(preview.plan.planName)} (${escapeHtml(preview.plan.memberLimitLabel)})</strong></div>
    <div><span>Modalidade / Valor</span><strong>${escapeHtml(preview.plan.billingCycleLabel)} — ${escapeHtml(preview.plan.priceLabel)}</strong></div>
    <div><span>Vigência</span><strong>Início: ${escapeHtml(formatPtBrDate(preview.plan.startDate))} • Renovação: ${escapeHtml(formatPtBrDate(preview.plan.renewalDate))}</strong></div>
  </section>

  ${clausesHtml}

  <section class="acceptance-box">
    <h3>Registro de Aceite Eletrônico</h3>
    ${acceptanceBlock}
  </section>
</body>
</html>`;
  }
}
