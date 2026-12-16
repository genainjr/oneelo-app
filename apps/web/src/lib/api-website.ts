import { cache } from 'react';
import type { GroupTerminology } from '@/types';
import type { PixKeyType } from './pix-brcode';
import { isReservedSlug, normalizeSlug } from './reserved-slugs';

export type ModalidadeCulto = 'PRESENCIAL' | 'ONLINE' | 'HIBRIDO';
export type DnsStatus = 'PENDING' | 'ACTIVE' | 'ERROR';

export interface DnsTargetsInfo {
  cnameTarget: string;
  apexIp: string;
  vercelConfigured: boolean;
}

export interface DomainVerificationChallenge {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

export interface CustomDomainStatusResponse {
  customDomain: string | null;
  dnsStatus: DnsStatus;
  verified?: boolean;
  dnsMatched?: boolean;
  vercelVerified?: boolean;
  isApex?: boolean;
  recordType?: 'CNAME' | 'A_TXT' | 'NONE';
  observedRecords?: string[];
  verificationChallenges?: DomainVerificationChallenge[];
  details?: string;
  dnsTargets?: DnsTargetsInfo;
  dnsCheckedAt?: string | null;
  customDomainVerifiedAt?: string | null;
  removed?: boolean;
}

export interface PublicSiteTenant {
  nome: string;
  slug: string;
  logoUrl?: string | null;
  pwaIconUrl?: string | null;
  themePalette?: string | null;
  primaryColor?: string | null;
  email?: string | null;
  telefone?: string | null;
  groupTerminology?: GroupTerminology;
  groupTerminologyCustom?: string | null;
}

export interface PublicSiteConfig {
  tituloHero: string | null;
  subtituloHero: string | null;
  bannerUrl: string | null;
  versiculoTema: string | null;
  versiculoReferencia: string | null;
  sobreNos: string | null;
  historia: string | null;
  visaoValores: string | null;
  pastoresNomes: string | null;
  pastoresBio: string | null;
  pastoresFotoUrl: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  cep: string | null;
  googleMapsUrl: string | null;
  horarioSecretaria: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  facebookUrl: string | null;
  spotifyUrl: string | null;
  whatsappAtendimento: string | null;
}

export interface PublicChurchSchedule {
  id: string;
  diaSemana: number;
  horario: string;
  titulo: string;
  descricao: string | null;
  modalidade: ModalidadeCulto;
  ordem: number;
  ativo: boolean;
}

export interface PublicTenantNews {
  id: string;
  titulo: string;
  slug: string;
  resumo: string | null;
  conteudo: string;
  imagemUrl: string | null;
  dataPublicacao: string;
  destaque: boolean;
  ativo: boolean;
}

export interface PublicSitePix {
  pixKeyType: PixKeyType;
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  brCode: string;
}

export interface PublicSiteEvent {
  id: string;
  titulo: string;
  descricao: string | null;
  dataInicio: string;
  dataFim: string | null;
  local: string | null;
  status: 'AGENDADO' | 'CANCELADO';
  bannerUrl: string | null;
  aceitaInscricao: boolean;
  permitirInscricaoPublica: boolean;
  limiteVagas: number | null;
  inscricoesEncerramEm: string | null;
  exigirCheckin: boolean;
  vagasOcupadas: number;
  vagasRestantes: number | null;
  inscricoesAbertas: boolean;
}

export interface PublicSiteData {
  tenant: PublicSiteTenant;
  config: PublicSiteConfig | null;
  schedules: PublicChurchSchedule[];
  news: PublicTenantNews[];
  pix?: PublicSitePix | null;
  events?: PublicSiteEvent[];
}

export interface PublicEventDetailResponse {
  tenant: PublicSiteTenant;
  evento: PublicSiteEvent;
}

export interface PublicEventTicketSummary {
  id: string;
  codigoConfirmacao: string;
  ticketToken: string;
  nome: string;
  status: 'CONFIRMADA' | 'PRESENTE' | 'CANCELADA';
  checkedInAt?: string | null;
  createdAt: string;
}

export interface PublicEventTicketDetailResponse {
  tenant: PublicSiteTenant;
  evento: {
    id: string;
    titulo: string;
    descricao: string | null;
    dataInicio: string;
    dataFim: string | null;
    local: string | null;
    status: 'AGENDADO' | 'CANCELADO';
    bannerUrl: string | null;
    exigirCheckin: boolean;
  };
  ticket: PublicEventTicketSummary & {
    origem: 'MEMBRO' | 'PUBLICO';
    cancelledAt: string | null;
    canSelfCancel: boolean;
  };
}

export interface PublicNewsDetailResponse {
  tenant: Pick<
    PublicSiteTenant,
    'nome' | 'slug' | 'logoUrl' | 'pwaIconUrl' | 'themePalette' | 'primaryColor'
  >;
  news: PublicTenantNews;
}

export interface AdminWebsiteConfig extends PublicSiteConfig {
  id: string;
  tenantId: string;
  customDomain: string | null;
  dnsStatus: DnsStatus;
  dnsCheckedAt?: string | null;
  customDomainVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminWebsiteConfigResponse {
  tenant: PublicSiteTenant & { id: string; plano?: 'GRATUITO' | 'BASICO' | 'PROFISSIONAL' };
  canUseCustomDomain?: boolean;
  dnsTargets?: DnsTargetsInfo;
  config: AdminWebsiteConfig | null;
}

function getServerApiBase(): string {
  return (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:4001'
  );
}

export const getPublicSiteData = cache(
  async (slug: string): Promise<PublicSiteData | null> => {
    const cleanSlug = normalizeSlug(slug || '');
    if (!cleanSlug || isReservedSlug(cleanSlug)) {
      return null;
    }

    try {
      const res = await fetch(
        `${getServerApiBase()}/api/public/site/${encodeURIComponent(cleanSlug)}`,
        {
          next: { revalidate: 60, tags: ['site', `site-${cleanSlug}`] },
          signal: AbortSignal.timeout(8000),
        },
      );

      if (!res.ok) {
        return null;
      }

      return (await res.json()) as PublicSiteData;
    } catch {
      return null;
    }
  },
);

export const getPublicNewsItem = cache(
  async (
    slug: string,
    noticiaSlug: string,
  ): Promise<PublicNewsDetailResponse | null> => {
    const cleanSlug = normalizeSlug(slug || '');
    const cleanNewsSlug = normalizeSlug(noticiaSlug || '');

    if (!cleanSlug || !cleanNewsSlug || isReservedSlug(cleanSlug)) {
      return null;
    }

    try {
      const res = await fetch(
        `${getServerApiBase()}/api/public/site/${encodeURIComponent(cleanSlug)}/noticias/${encodeURIComponent(cleanNewsSlug)}`,
        {
          next: { revalidate: 60, tags: ['site', `site-${cleanSlug}`] },
          signal: AbortSignal.timeout(8000),
        },
      );

      if (!res.ok) {
        return null;
      }

      return (await res.json()) as PublicNewsDetailResponse;
    } catch {
      return null;
    }
  },
);

export async function getPublicEventDetail(
  slug: string,
  eventoId: string,
): Promise<PublicEventDetailResponse | null> {
  const cleanSlug = normalizeSlug(slug || '');
  const cleanEventId = (eventoId || '').trim();

  if (!cleanSlug || !cleanEventId || isReservedSlug(cleanSlug)) {
    return null;
  }

  try {
    const res = await fetch(
      `${getServerApiBase()}/api/public/site/${encodeURIComponent(cleanSlug)}/eventos/${encodeURIComponent(cleanEventId)}`,
      {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicEventDetailResponse;
  } catch {
    return null;
  }
}

export async function getPublicEventTicket(
  slug: string,
  eventoId: string,
  token: string,
): Promise<PublicEventTicketDetailResponse | null> {
  const cleanSlug = normalizeSlug(slug || '');
  const cleanEventId = (eventoId || '').trim();
  const cleanToken = (token || '').trim();

  if (!cleanSlug || !cleanEventId || !cleanToken || isReservedSlug(cleanSlug)) {
    return null;
  }

  try {
    const res = await fetch(
      `${getServerApiBase()}/api/public/site/${encodeURIComponent(cleanSlug)}/eventos/${encodeURIComponent(cleanEventId)}/ingresso/${encodeURIComponent(cleanToken)}`,
      {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicEventTicketDetailResponse;
  } catch {
    return null;
  }
}

function getClientPublicApiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
}

export async function registerPublicEvent(
  slug: string,
  eventoId: string,
  payload: {
    nome: string;
    whatsapp: string;
    email?: string;
    observacao?: string;
    desejaContatoPastoral?: boolean;
    website?: string;
    turnstileToken?: string;
  },
): Promise<{
  created: boolean;
  honeypot?: boolean;
  ticket: PublicEventTicketSummary | null;
}> {
  const res = await fetch(
    `${getClientPublicApiBase()}/api/public/site/${encodeURIComponent(normalizeSlug(slug))}/eventos/${encodeURIComponent(eventoId)}/inscricoes`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.message || 'Não foi possível concluir a inscrição.') as Error & {
      status?: number;
      code?: string;
      existingTicket?: PublicEventTicketSummary;
    };
    error.status = res.status;
    error.code = data.code;
    error.existingTicket = data.existingTicket;
    throw error;
  }
  return data;
}

export async function lookupPublicEventTickets(
  slug: string,
  eventoId: string,
  payload: { whatsapp: string; identificador: string },
): Promise<{ tickets: PublicEventTicketSummary[] }> {
  const res = await fetch(
    `${getClientPublicApiBase()}/api/public/site/${encodeURIComponent(normalizeSlug(slug))}/eventos/${encodeURIComponent(eventoId)}/ingressos/consultar`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Nenhuma inscrição encontrada.');
  }
  return data;
}

export async function cancelPublicEventTicket(
  slug: string,
  eventoId: string,
  token: string,
  payload: { whatsapp: string },
): Promise<{ cancelled: boolean; alreadyCancelled: boolean }> {
  const res = await fetch(
    `${getClientPublicApiBase()}/api/public/site/${encodeURIComponent(normalizeSlug(slug))}/eventos/${encodeURIComponent(eventoId)}/ingresso/${encodeURIComponent(token)}`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Não foi possível cancelar a inscrição.');
  }
  return data;
}
