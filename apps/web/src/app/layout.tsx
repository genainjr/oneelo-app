import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getLocale } from 'next-intl/server';
import { LegacyDomainMigrationBanner } from '@/components/app/legacy-domain-migration-banner';
import { resolveRequestOrigin } from '@/lib/request-origin';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0f2f73',
};

export async function generateMetadata(): Promise<Metadata> {
  const origin = await resolveRequestOrigin();
  const ogImageUrl = `${origin}/og/oneelo`;

  return {
    metadataBase: new URL(origin),
    applicationName: 'One Elo',
    title: {
      default: 'One Elo — Gestão para Comunidades e Igrejas',
      template: '%s | One Elo',
    },
    description:
      'One Elo — plataforma de gestão para comunidades e igrejas da Lookup Labs.',
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      url: origin,
      siteName: 'One Elo',
      title: 'One Elo — Gestão para Comunidades e Igrejas',
      description:
        'Membros, Escalas em PDF/PNG, Agenda, Financeiro com PIX 0% taxa, App PWA e Site da Comunidade. Comece grátis até 50 membros.',
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          type: 'image/png',
          alt: 'One Elo — Gestão para Comunidades e Igrejas',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'One Elo — Gestão para Comunidades e Igrejas',
      description:
        'Grátis até 50 membros ativos · PIX 0% taxa · Escalas PDF/PNG · App PWA e Site da Comunidade.',
      images: [ogImageUrl],
    },
    appleWebApp: {
      capable: true,
      title: 'One Elo',
      statusBarStyle: 'default',
    },
    icons: {
      shortcut: '/favicon.ico',
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      apple: [
        {
          url: '/apple-touch-icon.png',
          sizes: '180x180',
          type: 'image/png',
        },
      ],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${plusJakartaSans.variable} h-full`}>
      <body className="min-h-full bg-gray-50 font-sans antialiased">
        <NextIntlClientProvider messages={messages}>
          <LegacyDomainMigrationBanner />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
