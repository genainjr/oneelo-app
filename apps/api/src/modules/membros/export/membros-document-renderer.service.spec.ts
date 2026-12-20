import { StatusMembro } from '@prisma/client';
import {
  MembrosDocumentRendererService,
  renderMembrosPdfHtml,
} from './membros-document-renderer.service';
import type { MembrosDocumentInput } from './membros-document.types';

describe('MembrosDocumentRendererService', () => {
  const baseInput: MembrosDocumentInput = {
    tenantId: 'tenant-1',
    organizationName: 'Igreja Batista Central',
    logoUrl: null,
    issuedAt: new Date('2026-12-19T10:00:00.000Z'),
    isAdminOrStaff: true,
    filters: {
      nome: 'Maria',
      status: StatusMembro.ATIVO,
      aniversarioMes: '12',
    },
    summary: {
      total: 1,
      ativos: 1,
      comMinisterio: 1,
      aniversariantes: 1,
      semTelefone: 0,
    },
    membros: [
      {
        id: 'membro-1',
        nome: 'Maria Silva',
        status: StatusMembro.ATIVO,
        whatsapp: '11999998888',
        email: 'maria@exemplo.com',
        dataNascimento: new Date('1990-12-15T00:00:00.000Z'),
        tags: ['Batizada', 'Líder'],
        ministerios: [{ nome: 'Louvor', role: 'LIDER' }],
      },
    ],
  };

  it('renders official PDF HTML with header, filter chips, KPIs and member row', () => {
    const html = renderMembrosPdfHtml(baseInput);

    expect(html).toContain('Listagem Oficial de Membros');
    expect(html).toContain('Igreja Batista Central');
    expect(html).toContain('Busca: Maria');
    expect(html).toContain('Status: Ativo');
    expect(html).toContain('Aniversariantes: Dezembro');
    expect(html).toContain('Maria Silva');
    expect(html).toContain('11999998888');
    expect(html).toContain('15/12/1990');
    expect(html).toContain('Louvor (Líder)');
    expect(html).toContain('Tags: Batizada, Líder');
  });

  it('renders empty state when no members match filters', () => {
    const html = renderMembrosPdfHtml({
      ...baseInput,
      summary: {
        total: 0,
        ativos: 0,
        comMinisterio: 0,
        aniversariantes: 0,
        semTelefone: 0,
      },
      membros: [],
    });

    expect(html).toContain('Nenhum membro encontrado para os filtros aplicados.');
  });

  it('renderPdf generates PDF buffer and caches result', async () => {
    const mockPage = {
      setContent: jest.fn().mockResolvedValue(undefined),
      pdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4\n/Type /Page\n%%EOF')),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const mockBrowser = {
      newPage: jest.fn().mockResolvedValue(mockPage),
    };
    const chromiumRenderer = {
      runSerialRender: jest.fn((_opts, fn) => fn(mockBrowser, () => 10)),
      waitForImages: jest.fn().mockResolvedValue(undefined),
      logRenderMetrics: jest.fn(),
      logCacheHitMetrics: jest.fn(),
    } as any;
    const documentCache = {
      get: jest.fn().mockReturnValue(undefined),
      set: jest.fn(),
      isNotModified: jest.fn().mockReturnValue(false),
    } as any;
    const tenantLogo = {
      resolveTenantLogoDataUri: jest.fn().mockResolvedValue(null),
      getLookupLabsLogoDataUri: jest.fn().mockReturnValue(null),
    } as any;

    const service = new MembrosDocumentRendererService(
      chromiumRenderer,
      documentCache,
      tenantLogo,
    );

    const result = await service.renderPdf(baseInput);
    expect(result.kind).toBe('single');
    if (result.kind === 'single') {
      expect(result.mimeType).toBe('application/pdf');
      expect(result.fileName).toMatch(/^membros-\d{4}-\d{2}-\d{2}\.pdf$/);
      expect(result.buffer).toBeInstanceOf(Buffer);
    }
    expect(documentCache.set).toHaveBeenCalled();
  });
});
