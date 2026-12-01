import type { Metadata } from 'next';
import { LandingNavbar } from '@/components/landing/landing-navbar';
import { LandingHero } from '@/components/landing/landing-hero';
import { LandingShowcase } from '@/components/landing/landing-showcase';
import { LandingPricing } from '@/components/landing/landing-pricing';
import { LandingFaqAndLead } from '@/components/landing/landing-faq-and-lead';
import { LandingFooter } from '@/components/landing/landing-footer';
import { DEFAULT_WHATSAPP_TEMPLATE } from '@/lib/plans-catalog';
import { resolveRequestOrigin } from '@/lib/request-origin';
import type { PlatformContact } from '@/types';

export async function generateMetadata(): Promise<Metadata> {
  const origin = await resolveRequestOrigin();
  const ogImageUrl = `${origin}/og/oneelo`;

  return {
    metadataBase: new URL(origin),
    title:
      'One Elo — Gestão para Comunidades e Igrejas | Escalas, Financeiro PIX e App PWA',
    description:
      'Plataforma completa de gestão para comunidades e igrejas: secretaria, membros, ministérios, escalas em PDF/PNG, financeiro com dízimos PIX (0% taxa), App PWA e site da comunidade. Comece grátis até 50 membros.',
    keywords: [
      'gestão para comunidades e igrejas',
      'gestão de comunidades',
      'sistema para igrejas',
      'gestão de igrejas',
      'escala de ministérios',
      'financeiro para igrejas',
      'dízimos pix sem taxa',
      'app para igreja pwa',
      'One Elo',
      'Lookup Labs',
    ],
    alternates: {
      canonical: '/',
    },
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      url: origin,
      siteName: 'One Elo',
      title:
        'One Elo — Gestão completa para comunidades e igrejas, da secretaria ao dízimo PIX',
      description:
        'Comece grátis até 50 membros ativos. Escalas, agenda, financeiro com PIX 0% taxa, carteirinha digital, app PWA e site da comunidade sem fidelidade.',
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
  };
}

const FALLBACK_CONTACT: PlatformContact = {
  commercialWhatsapp: null,
  commercialEmail: null,
  whatsappGreetingTemplate: DEFAULT_WHATSAPP_TEMPLATE,
};

async function fetchPlatformContact(): Promise<PlatformContact> {
  const apiBase = (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:4001'
  ).replace(/\/+$/, '');

  try {
    const res = await fetch(`${apiBase}/api/public/platform-contact`, {
      next: { revalidate: 300, tags: ['platform-contact'] },
      signal: AbortSignal.timeout(2500),
    });

    if (!res.ok) {
      return FALLBACK_CONTACT;
    }

    const data = (await res.json()) as Partial<PlatformContact>;
    return {
      commercialWhatsapp: data.commercialWhatsapp ?? null,
      commercialEmail: data.commercialEmail ?? null,
      whatsappGreetingTemplate:
        data.whatsappGreetingTemplate || DEFAULT_WHATSAPP_TEMPLATE,
    };
  } catch {
    // Proteção contra cold start do Render Free: nunca trava nem quebra a Landing Page
    return FALLBACK_CONTACT;
  }
}

export default async function HomePage() {
  const [contact, origin] = await Promise.all([
    fetchPlatformContact(),
    resolveRequestOrigin(),
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'One Elo',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, iOS (PWA), Android (PWA)',
    description:
      'Sistema completo de gestão para comunidades e igrejas: secretaria, membros, escalas em PDF/PNG, agenda, financeiro com PIX 0% taxa, carteirinha digital e site da comunidade.',
    url: origin,
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice: '0',
      highPrice: '149',
      offerCount: '3',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Lookup Labs',
    },
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingNavbar />
      <main>
        <LandingHero contact={contact} />
        <LandingShowcase />
        <LandingPricing contact={contact} />
        <LandingFaqAndLead contact={contact} />
      </main>
      <LandingFooter contact={contact} />
    </div>
  );
}
