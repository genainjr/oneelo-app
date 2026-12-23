import type { Metadata } from 'next';
import { ChurchSignupPageView } from '@/components/public-site/signup/church-signup-page-view';
import {
  normalizeSignupCycleParam,
  normalizeSignupPlanParam,
} from '@/lib/plans-catalog';
import { resolveRequestOrigin } from '@/lib/request-origin';

export async function generateMetadata(): Promise<Metadata> {
  const origin = await resolveRequestOrigin();
  const ogImageUrl = `${origin}/og/oneelo`;

  return {
    metadataBase: new URL(origin),
    title: 'Começar — Crie sua Comunidade ou Igreja na One Elo',
    description:
      'Crie o ambiente da sua comunidade ou igreja na One Elo em menos de 1 minuto no plano Gratuito, Essencial ou Profissional.',
    alternates: { canonical: '/comecar' },
    openGraph: {
      title: 'Começar — Crie sua Comunidade ou Igreja na One Elo',
      description:
        'Comece grátis até 50 membros ou contrate Essencial e Profissional com cobrança PIX, Boleto ou Cartão.',
      type: 'website',
      locale: 'pt_BR',
      url: `${origin}/comecar`,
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
      title: 'Começar — Crie sua Comunidade ou Igreja na One Elo',
      description:
        'Gratuito até 50 membros · Essencial e Profissional com PIX, Boleto ou Cartão.',
      images: [ogImageUrl],
    },
  };
}

export const dynamic = 'force-dynamic';

export default async function ComecarPage({
  searchParams,
}: {
  searchParams: Promise<{ plano?: string; ciclo?: string }>;
}) {
  const params = await searchParams;
  const initialPlan = normalizeSignupPlanParam(params?.plano);
  const initialCycle = normalizeSignupCycleParam(params?.ciclo);

  const turnstileSiteKey =
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
    process.env.TURNSTILE_SITE_KEY?.trim() ||
    '';

  return (
    <ChurchSignupPageView
      turnstileSiteKey={turnstileSiteKey}
      initialPlan={initialPlan}
      initialCycle={initialCycle}
    />
  );
}
