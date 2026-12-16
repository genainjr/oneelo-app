import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  TENANT_BRAND_COOKIE,
  parseTenantBrandCookie,
} from '@/lib/tenant-brand-cookie';

const oneEloManifest = {
  name: 'One Elo',
  short_name: 'One Elo',
  description:
    'One Elo — plataforma de gestão para comunidades e igrejas da Lookup Labs.',
  id: '/dashboard',
  start_url: '/dashboard?source=pwa',
  scope: '/',
  display: 'standalone',
  background_color: '#ffffff',
  theme_color: '#0f2f73',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    {
      src: '/maskable-icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

export async function GET() {
  const cookieStore = await cookies();
  const tenantBrand = parseTenantBrandCookie(
    cookieStore.get(TENANT_BRAND_COOKIE)?.value,
  );

  if (tenantBrand) {
    const shortName = tenantBrand.pwaShortName || tenantBrand.nome;
    return NextResponse.json(
      {
        ...oneEloManifest,
        name: tenantBrand.nome,
        short_name: shortName,
        theme_color: '#09090b',
        background_color: '#ffffff',
      },
      {
        headers: {
          'Content-Type': 'application/manifest+json',
          'Cache-Control': 'private, no-cache',
        },
      },
    );
  }

  return NextResponse.json(oneEloManifest, {
    headers: {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': 'public, max-age=3600, must-revalidate',
    },
  });
}
