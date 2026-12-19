import { StatusMembro } from '@prisma/client';
import { renderMembrosPdfHtml } from './membros-document-renderer.service';
import type { MembrosDocumentInput } from './membros-document.types';

describe('MembrosDocumentRendererService', () => {
  const baseInput: MembrosDocumentInput = {
    tenantId: 'tenant-1',
    organizationName: 'Igreja Batista Central',
    logoUrl: null,
    cidade: 'São Paulo',
    estado: 'SP',
    periodLabel: '',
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
});
