import {
  FrequenciaGrupo,
  GroupTerminology,
  GrupoMembroRole,
  PerfilGrupo,
  StatusGrupo,
} from '@prisma/client';
import { chromium } from 'playwright';
import { renderPdfFooterTemplate } from '../../../common/export';
import {
  CHROMIUM_LOW_MEMORY_ARGS,
  ExportServiceUnavailableException,
  GruposDocumentRendererService,
  renderGruposPdfHtml,
  renderGruposStyles,
} from './grupos-document-renderer.service';
import type { GruposDocumentInput } from './grupos-document.types';

function makeSampleInput(
  overrides: Partial<GruposDocumentInput> = {},
): GruposDocumentInput {
  return {
    tenantId: 'tenant-1',
    organizationName: 'Igreja Batista Central',
    logoUrl: null,
    issuedAt: new Date('2026-11-19T15:00:00.000Z'),
    groupTerminology: GroupTerminology.GRUPOS_CRESCIMENTO,
    isAdminOrStaff: true,
    filters: {},
    summary: {
      gruposAtivos: 4,
      mediaPresencaSemana: 82,
      visitantesSemana: 6,
      relatoriosPendentes: 1,
      membrosSemGrupo: 12,
    },
    groups: [
      {
        id: 'grp-1',
        nome: 'Grupo Esperança',
        status: StatusGrupo.ATIVO,
        perfis: [PerfilGrupo.CASAIS],
        frequencia: FrequenciaGrupo.SEMANAL,
        diaSemana: 3,
        horario: '20:00',
        bairro: 'Centro',
        cidade: 'São Paulo',
        activeMembersCount: 14,
        weeklyReportStatus: 'ENTREGUE',
        leaders: [
          { nome: 'João Silva', role: GrupoMembroRole.LEADER },
          { nome: 'Maria Souza', role: GrupoMembroRole.CO_LEADER },
        ],
      },
    ],
    alertasAusencia: [
      {
        grupoNome: 'Grupo Esperança',
        membroNome: 'Pedro Alves',
        faltasSeguidas: 3,
      },
    ],
    ...overrides,
  };
}

describe('GruposDocumentRendererService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('oculta .header-period em .grp-pdf-document e define margens A4 landscape alinhadas ao rodape', () => {
    const styles = renderGruposStyles();
    expect(styles).toContain(
      '.grp-pdf-document .header-period { display: none; }',
    );
    expect(styles).toContain(
      '@page { size: A4 landscape; margin: 8mm 8mm 12mm 8mm; }',
    );
    expect(styles).toContain(
      '.grp-pdf-document .document-header { margin-bottom: 3.5mm; }',
    );
  });

  it('renderiza cabecalho padronizado sem brand inline, com data em America/Sao_Paulo, KPIs, terminologias e escape XSS', () => {
    // 01:00Z em 19/11 corresponde a 22:00 de 18/11 em America/Sao_Paulo
    const adminHtml = renderGruposPdfHtml(
      makeSampleInput({
        issuedAt: '2026-11-19T01:00:00.000Z',
        logoUrl: 'data:image/png;base64,tenantLogo',
        filters: {
          search: 'Esperança',
          perfil: PerfilGrupo.CASAIS,
          onlyMyGroups: true,
        },
      }),
      'data:image/png;base64,lookupLogo',
    );

    expect(adminHtml).toContain('<div class="grp-pdf-document">');
    expect(adminHtml).toContain('<h1>Saúde — Grupos de Crescimento</h1>');
    expect(adminHtml).toContain(
      '<p class="header-subtitle">Panorama geral dos grupos, frequência e cuidado pastoral</p>',
    );
    expect(adminHtml).toContain(
      '<strong class="organization">Igreja Batista Central</strong>',
    );
    expect(adminHtml).toContain('Emitido em 18/11/2026');
    expect(adminHtml).toContain(
      'class="tenant-logo" src="data:image/png;base64,tenantLogo"',
    );
    expect(adminHtml).not.toContain('<div class="brand">');
    expect(adminHtml).toContain('grp-kpi-grid--5');
    expect(adminHtml).toContain('Sem Grupo');
    expect(adminHtml).toContain('Busca: Esperança');
    expect(adminHtml).toContain('Perfil: Casais');
    expect(adminHtml).toContain('Somente meus grupos');
    expect(adminHtml).toContain('Alertas de Cuidado Pastoral');

    const leaderHtml = renderGruposPdfHtml(
      makeSampleInput({
        isAdminOrStaff: false,
        groupTerminology: GroupTerminology.CELULAS,
        groups: [],
        alertasAusencia: [],
      }),
      null,
    );
    expect(leaderHtml).toContain('<h1>Saúde — Células</h1>');
    expect(leaderHtml).toContain(
      '<p class="header-subtitle">Panorama dos grupos sob sua liderança</p>',
    );
    expect(leaderHtml).toContain('grp-kpi-grid--4');
    expect(leaderHtml).not.toContain('Sem Célula');
    expect(leaderHtml).toContain(
      'Nenhum grupo encontrado para os filtros aplicados.',
    );

    const customHtml = renderGruposPdfHtml(
      makeSampleInput({
        groupTerminology: GroupTerminology.PERSONALIZADO,
        groupTerminologyCustom: 'GCeM <i>',
      }),
      null,
    );
    expect(customHtml).toContain('<h1>Saúde — GCeM</h1>');
    expect(customHtml).toContain('Sem GCeM');

    const fallbackHtml = renderGruposPdfHtml(
      makeSampleInput({
        groupTerminology: GroupTerminology.PERSONALIZADO,
        groupTerminologyCustom: '  ',
      }),
      null,
    );
    expect(fallbackHtml).toContain('<h1>Saúde — Grupos de Crescimento</h1>');

    const xssHtml = renderGruposPdfHtml(
      makeSampleInput({
        organizationName: '<script>alert("org")</script>',
        filters: { search: '<img src=x onerror=alert(1)>' },
      }),
      null,
    );
    expect(xssHtml).not.toContain('<script>');
    expect(xssHtml).not.toContain('<img src=x');
    expect(xssHtml).toContain(
      '&lt;script&gt;alert(&quot;org&quot;)&lt;/script&gt;',
    );
  });

  it('gera ETag sensivel a tenantId e issuedDateKey e responde 304 Not Modified sem iniciar Chromium', async () => {
    const launchSpy = jest.spyOn(chromium, 'launch');
    const renderer = new GruposDocumentRendererService();
    const baseInput = makeSampleInput();

    const etag1 = renderer.computeEtag(baseInput);
    const etagDiffTenant = renderer.computeEtag({
      ...baseInput,
      tenantId: 'tenant-2',
    });
    const etagNextDay = renderer.computeEtag({
      ...baseInput,
      issuedAt: new Date('2026-11-20T15:00:00.000Z'),
    });

    expect(etag1).not.toBe(etagDiffTenant);
    expect(etag1).not.toBe(etagNextDay);

    const notModified = await renderer.renderPdf(baseInput, {
      ifNoneMatch: etag1,
    });
    expect(notModified).toEqual({
      kind: 'not-modified',
      etag: etag1,
      pageCount: 1,
      notModified: true,
    });
    expect(launchSpy).not.toHaveBeenCalled();
  });

  it('renderiza PDF em A4 landscape com .header-period oculto no HTML/CSS, paginacao no rodape e cache LRU', async () => {
    const fakePdfBuffer = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Page >> endobj\n%%EOF',
      'latin1',
    );
    const mockPage = {
      setContent: jest.fn().mockResolvedValue(undefined),
      evaluate: jest.fn().mockResolvedValue(undefined),
      pdf: jest.fn().mockResolvedValue(fakePdfBuffer),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const mockBrowser = {
      isConnected: jest.fn().mockReturnValue(true),
      newPage: jest.fn().mockResolvedValue(mockPage),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const launchSpy = jest
      .spyOn(chromium, 'launch')
      .mockResolvedValue(mockBrowser as any);

    const renderer = new GruposDocumentRendererService();
    const input = makeSampleInput();

    const first = await renderer.renderPdf(input);
    expect(launchSpy).toHaveBeenCalledTimes(1);
    expect(launchSpy).toHaveBeenCalledWith({
      headless: true,
      args: CHROMIUM_LOW_MEMORY_ARGS,
    });
    expect(first.kind).toBe('single');
    if (first.kind === 'single') {
      expect(first.mimeType).toBe('application/pdf');
      expect(first.fileName).toBe('saude-grupos-crescimento-2026-11-19.pdf');
      expect(first.pageCount).toBe(2);
      expect(first.etag).toBeTruthy();
      expect(first.buffer).toEqual(fakePdfBuffer);
    }

    const html = mockPage.setContent.mock.calls[0][0] as string;
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain(
      '.grp-pdf-document .header-period { display: none; }',
    );
    expect(html).toContain(
      '@page { size: A4 landscape; margin: 8mm 8mm 12mm 8mm; }',
    );
    expect(html).toContain('<div class="grp-pdf-document">');
    expect(html).toContain('Emitido em 19/11/2026');

    expect(mockBrowser.newPage).toHaveBeenCalledWith(
      expect.objectContaining({
        viewport: { width: 1123, height: 794 },
        deviceScaleFactor: 1,
      }),
    );
    expect(mockPage.pdf).toHaveBeenCalledWith(
      expect.objectContaining({
        format: 'A4',
        landscape: true,
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: expect.stringContaining('pageNumber'),
        margin: { top: '8mm', right: '8mm', bottom: '12mm', left: '8mm' },
      }),
    );

    const footerUsed = mockPage.pdf.mock.calls[0][0].footerTemplate as string;
    expect(footerUsed).toContain('totalPages');
    expect(footerUsed).toContain('One Elo');
    expect(footerUsed).toContain('Lookup Labs');

    const footerWithPages = renderPdfFooterTemplate(null, {
      showPageNumbers: true,
    });
    expect(footerWithPages).toContain('pageNumber');
    expect(footerWithPages).toContain('totalPages');

    const second = await renderer.renderPdf(input);
    expect(second).toEqual(first);
    expect(launchSpy).toHaveBeenCalledTimes(1);
  });

  it('rejeita com 503 (ExportServiceUnavailableException) quando a fila atinge o limite', async () => {
    let releaseFirstRender!: () => void;
    const firstRenderGate = new Promise<void>((resolve) => {
      releaseFirstRender = resolve;
    });

    const mockPage = {
      setContent: jest.fn(() => firstRenderGate),
      evaluate: jest.fn().mockResolvedValue(undefined),
      pdf: jest
        .fn()
        .mockResolvedValue(Buffer.from('%PDF-1.4\n/Type /Page\n%%EOF')),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const mockBrowser = {
      isConnected: () => true,
      newPage: jest.fn().mockResolvedValue(mockPage),
      close: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(chromium, 'launch').mockResolvedValue(mockBrowser as any);

    const renderer = new GruposDocumentRendererService();
    renderer.setLimitsForTesting({ maxQueueWaiting: 1 });

    const variantInput = (suffix: string): GruposDocumentInput => ({
      ...makeSampleInput(),
      organizationName: `Igreja ${suffix}`,
    });

    const p1 = renderer.renderPdf(variantInput('1'));
    const p2 = renderer.renderPdf(variantInput('2'));

    await expect(renderer.renderPdf(variantInput('3'))).rejects.toBeInstanceOf(
      ExportServiceUnavailableException,
    );

    releaseFirstRender();
    await Promise.all([p1, p2]);
  });

  it('encerra o browser e retorna 503 quando o timeout de renderizacao estoura', async () => {
    const closeSpy = jest.fn().mockResolvedValue(undefined);
    const neverEndingPdf = new Promise<Buffer>(() => undefined);
    const mockPage = {
      setContent: jest.fn().mockResolvedValue(undefined),
      evaluate: jest.fn().mockResolvedValue(undefined),
      pdf: jest.fn(() => neverEndingPdf),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const mockBrowser = {
      isConnected: () => true,
      newPage: jest.fn().mockResolvedValue(mockPage),
      close: closeSpy,
    };
    jest.spyOn(chromium, 'launch').mockResolvedValue(mockBrowser as any);

    const renderer = new GruposDocumentRendererService();
    renderer.setLimitsForTesting({ renderTimeoutMs: 40 });

    await expect(renderer.renderPdf(makeSampleInput())).rejects.toBeInstanceOf(
      ExportServiceUnavailableException,
    );
    expect(closeSpy).toHaveBeenCalled();
  });
});
