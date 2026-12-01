import { headers } from 'next/headers';

/**
 * Resolve dinamicamente o protocolo + host real da requisição atual
 * (ex.: domínio de staging na Vercel, domínio customizado ou produção),
 * evitando que metatags Open Graph (`og:image`, `og:url`) apontem para
 * produção enquanto o link compartilhado é de homologação/preview.
 */
export async function resolveRequestOrigin(): Promise<string> {
  try {
    const headersList = await headers();
    const rawHost =
      headersList.get('x-forwarded-host') || headersList.get('host') || '';
    const cleanHost = rawHost.split(',')[0]?.trim();

    if (cleanHost) {
      const rawProto = headersList.get('x-forwarded-proto') || '';
      const cleanProto =
        rawProto.split(',')[0]?.trim() ||
        (cleanHost.includes('localhost') || cleanHost.startsWith('127.0.0.1')
          ? 'http'
          : 'https');

      return `${cleanProto}://${cleanHost}`;
    }
  } catch {
    // Contextos estáticos sem request ativa usam fallback de ambiente
  }

  if (process.env.VERCEL_BRANCH_URL) {
    return `https://${process.env.VERCEL_BRANCH_URL.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://oneelo.vercel.app'
  ).replace(/\/+$/, '');
}
