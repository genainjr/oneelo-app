import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

export interface TurnstileVerificationResult {
  verified: boolean;
  bypassed: boolean;
}

interface CloudflareSiteVerifyResponse {
  success?: boolean;
  'error-codes'?: string[];
}

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 5_000;

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  async verifyToken(
    token?: string | null,
    remoteIp?: string,
  ): Promise<TurnstileVerificationResult> {
    const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
    const isProduction = process.env.NODE_ENV === 'production';

    if (!secretKey) {
      if (isProduction) {
        this.logger.error(
          'TURNSTILE_SECRET_KEY ausente em produção — bloqueando cadastro público (fail-closed).',
        );
        throw new ServiceUnavailableException(
          'Verificação de segurança temporariamente indisponível. Tente novamente em instantes.',
        );
      }

      return { verified: true, bypassed: true };
    }

    const trimmedToken = token?.trim();
    if (!trimmedToken) {
      throw new BadRequestException(
        'Confirme a verificação de segurança antes de criar sua igreja.',
      );
    }

    const body = new URLSearchParams({
      secret: secretKey,
      response: trimmedToken,
    });
    if (remoteIp) {
      body.set('remoteip', remoteIp);
    }

    let response: Response;
    try {
      response = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(
        `Falha de rede ao consultar Cloudflare Turnstile: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'Não foi possível validar a verificação de segurança agora. Tente novamente em instantes.',
      );
    }

    if (!response.ok) {
      this.logger.warn(`Cloudflare Turnstile respondeu status HTTP ${response.status}.`);
      throw new ServiceUnavailableException(
        'Verificação de segurança indisponível no momento. Tente novamente em instantes.',
      );
    }

    let payload: CloudflareSiteVerifyResponse;
    try {
      payload = (await response.json()) as CloudflareSiteVerifyResponse;
    } catch {
      throw new ServiceUnavailableException(
        'Resposta inválida do serviço de verificação de segurança.',
      );
    }

    if (!payload.success) {
      this.logger.warn(
        `Cloudflare Turnstile rejeitou token: ${(payload['error-codes'] ?? []).join(', ')}`,
      );
      throw new BadRequestException(
        'Verificação de segurança inválida ou expirada. Atualize a verificação e tente novamente.',
      );
    }

    return { verified: true, bypassed: false };
  }
}
