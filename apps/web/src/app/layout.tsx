import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getLocale } from 'next-intl/server';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0f2f73',
};

const SITE_ORIGIN = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://oneelo.vercel.app'
).replace(/\/+$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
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
    siteName: 'One Elo',
    title: 'One Elo — Gestão para Comunidades e Igrejas',
    description:
      'Membros, Escalas em PDF/PNG, Agenda, Financeiro com PIX 0% taxa, App PWA e Site da Comunidade. Comece grátis até 50 membros.',
    images: [
      {
        url: '/og/oneelo',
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
    images: ['/og/oneelo'],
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${inter.variable} h-full`}>
      <body className="min-h-full bg-gray-50 font-sans antialiased">
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
