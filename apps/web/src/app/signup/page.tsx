import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { ChurchSignupForm } from '@/components/public-site/signup/church-signup-form';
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

const FREE_BENEFITS = [
  {
    icon: Users,
    title: 'Até 50 membros ativos + visitantes ilimitados',
    text: 'Organize o rol da secretaria e receba visitantes ilimitados via QR Code.',
  },
  {
    icon: CalendarDays,
    title: 'Escalas, Agenda e PDF/PNG com sua logo',
    text: 'Monte escalas sem conflitos, publique na agenda e exporte artes prontas para WhatsApp.',
  },
  {
    icon: QrCode,
    title: 'Auto-cadastro público com triagem',
    text: 'Link e QR Code prontos para novos visitantes e pedidos de membresia nos cultos.',
  },
  {
    icon: Smartphone,
    title: 'App PWA instalável + Push Notifications',
    text: 'Voluntários recebem lembretes no celular e confirmam presença com um toque.',
  },
];

export const dynamic = 'force-dynamic';

export default function SignupPage() {
  const turnstileSiteKey =
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
    process.env.TURNSTILE_SITE_KEY?.trim() ||
    '';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Navbar compacta */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="One Elo"
              className="h-9 w-9 rounded-xl object-cover shadow-xs ring-1 ring-slate-200"
            />
            <div>
              <span className="block text-lg font-extrabold leading-none tracking-tight text-[#0f2f73]">
                One Elo
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Gestão para Comunidades e Igrejas
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-[#0f2f73]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Voltar ao site</span>
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-[#0f2f73]"
            >
              Entrar
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Coluna Esquerda: Proposta de Valor Oficial Azul One Elo */}
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f2f73] via-blue-800 to-blue-600 p-6 text-white shadow-xl shadow-blue-950/15 sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-sky-400/20 blur-3xl"
              />

              <div className="relative z-10 space-y-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-sky-100 backdrop-blur-sm">
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  Plano Gratuito Permanente · R$ 0/mês
                </span>

                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                    Crie o ambiente da sua comunidade ou igreja em menos de 1 minuto.
                  </h1>
                  <p className="mt-2.5 text-sm leading-relaxed text-blue-100">
                    Sem cartão de crédito, sem fidelidade e com acesso imediato ao painel da
                    secretaria e escalas ministeriais.
                  </p>
                </div>

                <div className="space-y-4">
                  {FREE_BENEFITS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sky-200">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-white">{item.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-blue-100/90">
                            {item.text}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-xs text-blue-50 backdrop-blur-sm">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <ShieldCheck className="h-4 w-4 text-sky-300" />
                    Evolua quando sua comunidade precisar
                  </div>
                  <p className="mt-1 leading-relaxed text-blue-100/90">
                    Todos os seus dados permanecem intactos se você decidir ativar Financeiro, PIX
                    0% taxa, Site da Comunidade ou Domínio Próprio no futuro.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna Direita: Formulário de Auto-Cadastro */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="mb-6 border-b border-slate-100 pb-4">
                <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                  Dados da sua comunidade ou igreja e acesso principal
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Você já entrará conectado como Administrador pronto para começar.
                </p>
              </div>

              <ChurchSignupForm initialTurnstileSiteKey={turnstileSiteKey} />

              <div className="mt-6 flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 pt-5 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Ambiente isolado e seguro
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Conformidade LGPD
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Acesso imediato
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
