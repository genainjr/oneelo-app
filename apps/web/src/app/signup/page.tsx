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
    title: 'Começar Grátis — Crie sua Comunidade ou Igreja na One Elo',
    description:
      'Crie o ambiente gratuito da sua comunidade ou igreja na One Elo em menos de 1 minuto. Até 50 membros ativos, visitantes ilimitados, escalas, agenda com PDF/PNG e App PWA.',
    alternates: { canonical: '/signup' },
    openGraph: {
      title: 'Começar Grátis — Crie sua Comunidade ou Igreja na One Elo',
      description:
        'Comece gratuitamente sem cartão de crédito e sem fidelidade: até 50 membros ativos, escalas, agenda e app PWA.',
      type: 'website',
      locale: 'pt_BR',
      url: `${origin}/signup`,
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
      title: 'Começar Grátis — Crie sua Comunidade ou Igreja na One Elo',
      description:
        'Até 50 membros ativos grátis · Visitantes ilimitados · Escalas PDF/PNG · App PWA.',
      images: [ogImageUrl],
    },
  };
}

export const dynamic = 'force-dynamic';

export default async function SignupPage({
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
