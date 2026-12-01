import type { MetadataRoute } from 'next';

function getSiteOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://oneelo.vercel.app'
  ).replace(/\/+$/, '');
}

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/signup', '/terms', '/privacy', '/og/'],
        disallow: [
          '/admin',
          '/api',
          '/dashboard',
          '/personal-panel',
          '/membros',
          '/ministerios',
          '/escalas',
          '/eventos',
          '/financeiro',
          '/documentos',
          '/configuracoes',
          '/meu-perfil',
          '/minhas-contribuicoes',
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
