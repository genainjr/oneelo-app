import { randomBytes, randomInt } from 'node:crypto';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateConfirmationCode(length = 4): string {
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    suffix += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return `EVT-${suffix}`;
}

export function generateTicketToken(): string {
  return randomBytes(24).toString('hex');
}

export interface ParsedCheckinIdentifier {
  inscricaoId?: string;
  codigoConfirmacao?: string;
  ticketToken?: string;
  mismatchEventoId?: string;
}

export function extractCheckinIdentifier(
  input: {
    inscricaoId?: string;
    codigoConfirmacao?: string;
    token?: string;
    qrPayload?: string;
  },
  expectedEventoId: string,
): ParsedCheckinIdentifier {
  if (input.inscricaoId?.trim()) {
    return { inscricaoId: input.inscricaoId.trim() };
  }

  if (input.token?.trim()) {
    return { ticketToken: input.token.trim() };
  }

  if (input.codigoConfirmacao?.trim()) {
    return { codigoConfirmacao: normalizeConfirmationCode(input.codigoConfirmacao) };
  }

  const raw = input.qrPayload?.trim();
  if (!raw) {
    return {};
  }

  // Format: oneelo:checkin:<eventoId>:<codigo>
  const structuredMatch = /^oneelo:checkin:([^:]+):([^:\s]+)$/i.exec(raw);
  if (structuredMatch) {
    const [, qrEventoId, code] = structuredMatch;
    if (qrEventoId !== expectedEventoId) {
      return { mismatchEventoId: qrEventoId };
    }
    return { codigoConfirmacao: normalizeConfirmationCode(code) };
  }

  // URL format: .../(?:[slug]/)?eventos/<eventoId>/ingresso/<token>
  try {
    const parsedUrl = new URL(raw.startsWith('http') ? raw : `https://oneelo.local${raw.startsWith('/') ? '' : '/'}${raw}`);
    const match = /\/eventos\/([^/]+)\/ingresso\/([^/?#]+)/i.exec(parsedUrl.pathname);
    if (match) {
      const [, urlEventoId, token] = match;
      if (urlEventoId !== expectedEventoId) {
        return { mismatchEventoId: urlEventoId };
      }
      return { ticketToken: decodeURIComponent(token) };
    }
    const codeParam = parsedUrl.searchParams.get('codigo') || parsedUrl.searchParams.get('code');
    if (codeParam) {
      return { codigoConfirmacao: normalizeConfirmationCode(codeParam) };
    }
  } catch {
    // Fallback to raw code check
  }

  return { codigoConfirmacao: normalizeConfirmationCode(raw) };
}

export function normalizeConfirmationCode(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!clean) return '';
  return clean.startsWith('EVT-') ? clean : clean.length <= 6 ? `EVT-${clean}` : clean;
}

export function maskPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  const last4 = digits.slice(-4);
  if (digits.startsWith('55') && digits.length >= 12) {
    const ddd = digits.slice(2, 4);
    return `(${ddd}) •••••-${last4}`;
  }
  return `•••••-${last4}`;
}

export function maskEmail(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '••••';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}•••@${domain}`;
}

export function isRegistrationWindowOpen(
  evento: {
    status: string;
    aceitaInscricao: boolean;
    dataInicio: Date;
    dataFim?: Date | null;
    inscricoesEncerramEm?: Date | null;
  },
  now: Date = new Date(),
): boolean {
  if (!evento.aceitaInscricao || evento.status !== 'AGENDADO') {
    return false;
  }
  const deadline = evento.inscricoesEncerramEm ?? evento.dataFim ?? evento.dataInicio;
  return now.getTime() <= new Date(deadline).getTime();
}

export function canSelfCancelRegistration(
  evento: {
    status: string;
    dataInicio: Date;
  },
  now: Date = new Date(),
): boolean {
  if (evento.status !== 'AGENDADO') {
    return false;
  }
  return now.getTime() < new Date(evento.dataInicio).getTime();
}
