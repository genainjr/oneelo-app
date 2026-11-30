import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { TurnstileService } from './turnstile.service';

describe('TurnstileService', () => {
  let service: TurnstileService;
  const originalEnvNode = process.env.NODE_ENV;
  const originalEnvSecret = process.env.TURNSTILE_SECRET_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    service = new TurnstileService();
    delete process.env.TURNSTILE_SECRET_KEY;
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  afterAll(() => {
    process.env.NODE_ENV = originalEnvNode;
    if (originalEnvSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = originalEnvSecret;
  });

  it('permite bypass explicito em desenvolvimento/testes quando TURNSTILE_SECRET_KEY nao estiver configurada', async () => {
    const res = await service.verifyToken(undefined, '127.0.0.1');
    expect(res).toEqual({ verified: true, bypassed: true });
  });

  it('aplica politica fail-closed (503) em producao quando TURNSTILE_SECRET_KEY estiver ausente', async () => {
    process.env.NODE_ENV = 'production';
    await expect(service.verifyToken('qualquer-token', '1.2.3.4')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('exige token quando TURNSTILE_SECRET_KEY estiver configurada', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-test';
    await expect(service.verifyToken('', '1.2.3.4')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('valida token com sucesso via siteverify da Cloudflare', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-test';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    }) as any;

    const res = await service.verifyToken('valid-token', '1.2.3.4');
    expect(res).toEqual({ verified: true, bypassed: false });
    expect(global.fetch).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('rejeita com BadRequestException quando siteverify retorna success: false', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-test';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false, 'error-codes': ['invalid-input-response'] }),
    }) as any;

    await expect(service.verifyToken('bad-token', '1.2.3.4')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('lanca ServiceUnavailableException quando ocorre falha de rede ou timeout', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-test';
    global.fetch = jest.fn().mockRejectedValue(new Error('timeout')) as any;

    await expect(service.verifyToken('valid-token', '1.2.3.4')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
