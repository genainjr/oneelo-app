import {
  canSelfCancelRegistration,
  extractCheckinIdentifier,
  generateConfirmationCode,
  generateTicketToken,
  isRegistrationWindowOpen,
  maskEmail,
  maskPhone,
  normalizeConfirmationCode,
} from './evento-inscricao.helper';

describe('evento-inscricao.helper', () => {
  it('gera codigoConfirmacao no formato EVT-XXXX sem caracteres ambiguos', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateConfirmationCode();
      expect(code).toMatch(/^EVT-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    }
  });

  it('gera ticketToken aleatorio de alta entropia', () => {
    const t1 = generateTicketToken();
    const t2 = generateTicketToken();
    expect(t1).toHaveLength(48);
    expect(t1).not.toBe(t2);
  });

  it('normaliza codigo curto com ou sem prefixo EVT-', () => {
    expect(normalizeConfirmationCode(' 4k9p ')).toBe('EVT-4K9P');
    expect(normalizeConfirmationCode('evt-4k9p')).toBe('EVT-4K9P');
  });

  it('extrai identificador de check-in de URL de ingresso, payload estruturado e codigo direto', () => {
    expect(
      extractCheckinIdentifier(
        {
          qrPayload:
            'https://igreja.oneelo.com.br/eventos/ev-1/ingresso/abc123token',
        },
        'ev-1',
      ),
    ).toEqual({ ticketToken: 'abc123token' });

    expect(
      extractCheckinIdentifier(
        { qrPayload: 'oneelo:checkin:ev-2:4k9p' },
        'ev-1',
      ),
    ).toEqual({ mismatchEventoId: 'ev-2' });

    expect(
      extractCheckinIdentifier({ qrPayload: '4k9p' }, 'ev-1'),
    ).toEqual({ codigoConfirmacao: 'EVT-4K9P' });
  });

  it('mascara telefone e e-mail corretamente para LGPD', () => {
    expect(maskPhone('+5511999991234')).toBe('(11) •••••-1234');
    expect(maskPhone('123')).toBe('••••');
    expect(maskPhone(null)).toBeNull();

    expect(maskEmail('joao.silva@igreja.org')).toBe('jo•••@igreja.org');
    expect(maskEmail(null)).toBeNull();
  });

  it('valida janela de inscricao e autocancelamento', () => {
    const future = new Date(Date.now() + 3_600_000);
    const past = new Date(Date.now() - 3_600_000);

    expect(
      isRegistrationWindowOpen({
        status: 'AGENDADO',
        aceitaInscricao: true,
        dataInicio: future,
        inscricoesEncerramEm: null,
      }),
    ).toBe(true);

    expect(
      isRegistrationWindowOpen({
        status: 'CANCELADO',
        aceitaInscricao: true,
        dataInicio: future,
      }),
    ).toBe(false);

    expect(
      isRegistrationWindowOpen({
        status: 'AGENDADO',
        aceitaInscricao: true,
        dataInicio: future,
        inscricoesEncerramEm: past,
      }),
    ).toBe(false);

    expect(
      canSelfCancelRegistration({ status: 'AGENDADO', dataInicio: future }),
    ).toBe(true);
    expect(
      canSelfCancelRegistration({ status: 'AGENDADO', dataInicio: past }),
    ).toBe(false);
  });
});
