import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Globe,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { buildCommercialWhatsappUrl } from '@/lib/plans-catalog';
import type { PlatformContact } from '@/types';

export function LandingHero({ contact }: { contact: PlatformContact }) {
  const consultantWhatsapp = buildCommercialWhatsappUrl({
    whatsapp: contact.commercialWhatsapp,
    template:
      'Olá! Gostaria de conhecer os planos da One Elo para a minha comunidade/igreja.',
  });

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white via-blue-50/40 to-white pb-16 pt-12 sm:pb-24 sm:pt-16 lg:pt-20">
      {/* Glow decorativo em Azul oficial One Elo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-r from-blue-600/15 via-sky-400/15 to-[#0f2f73]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Copy principal */}
          <div className="lg:col-span-6">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-blue-200 bg-blue-50/90 px-3.5 py-1.5 text-xs font-semibold text-[#0f2f73]">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              <span>Grátis até 50 membros · PIX 0% taxa · Sem fidelidade</span>
            </div>

            <h1 className="mt-5 text-3xl font-extrabold leading-[1.12] tracking-tight text-slate-950 sm:text-5xl">
              Gestão completa para comunidades e igrejas,{' '}
              <span className="bg-gradient-to-r from-[#0f2f73] via-blue-600 to-sky-600 bg-clip-text text-transparent">
                da secretaria ao dízimo PIX
              </span>
              .
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Centralize <strong>Membros, Ministérios, Escalas com PDF/PNG, Agenda, Financeiro
              com PIX (0% taxa), App PWA e Site da Comunidade</strong> em uma plataforma moderna —
              com preços transparentes e zero contrato de fidelidade.
            </p>

            {/* Duplo CTA */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/comecar"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0f2f73] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-900/20 transition hover:bg-blue-700 sm:text-base"
              >
                Começar Grátis (até 50 membros)
                <ArrowRight className="h-4 w-4" />
              </Link>

              {consultantWhatsapp ? (
                <a
                  href={consultantWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-blue-400 hover:bg-blue-50/50 hover:text-[#0f2f73] sm:text-base"
                >
                  Falar com Consultor
                </a>
              ) : (
                <a
                  href="#pricing"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-blue-400 hover:bg-blue-50/50 hover:text-[#0f2f73] sm:text-base"
                >
                  Ver Planos e Preços
                </a>
              )}
            </div>

            {/* Trust indicators */}
            <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs font-medium text-slate-600 sm:flex sm:flex-wrap sm:items-center sm:gap-5">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                Sem cartão de crédito
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                0% taxa nos dízimos PIX
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                Visitantes ilimitados
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                Conformidade LGPD
              </span>
            </div>
          </div>

          {/* Mockup Rico: Dashboard Administrativo + App Mobile do Voluntário */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-xl">
              {/* Janela Desktop Dashboard */}
              <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-blue-950/15">
                {/* Browser top bar */}
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  </div>
                  <span className="rounded-md bg-white px-3 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200/80">
                    oneelo.app · Painel da Secretaria
                  </span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#0f2f73]">
                    AO VIVO
                  </span>
                </div>

                {/* Conteúdo Dashboard */}
                <div className="grid grid-cols-12">
                  {/* Mini sidebar */}
                  <div className="col-span-3 hidden space-y-2 bg-[#0f2f73] p-3 text-blue-100 sm:block">
                    <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/15 text-[10px] font-bold text-white">
                        IE
                      </span>
                      <span className="truncate text-[11px] font-bold text-white">
                        Igreja Esperança
                      </span>
                    </div>
                    <div className="rounded-lg bg-white/15 px-2 py-1.5 text-[10px] font-semibold text-white">
                      Dashboard
                    </div>
                    <div className="px-2 py-1 text-[10px] text-blue-200/80">Membros</div>
                    <div className="px-2 py-1 text-[10px] text-blue-200/80">Escalas</div>
                    <div className="px-2 py-1 text-[10px] text-blue-200/80">Financeiro</div>
                    <div className="px-2 py-1 text-[10px] text-blue-200/80">Site Público</div>
                  </div>

                  {/* Main area */}
                  <div className="col-span-12 space-y-3.5 p-4 sm:col-span-9 sm:p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
                          Visão Geral da Semana
                        </p>
                        <p className="text-sm font-bold text-slate-900">
                          Igreja Esperança · Sede
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                        <Globe className="h-3 w-3" />
                        Site Ativo
                      </span>
                    </div>

                    {/* 3 Stat cards */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                          <Users className="h-3.5 w-3.5 text-blue-600" />
                          Membros
                        </div>
                        <p className="mt-1 text-lg font-extrabold text-slate-900">184</p>
                        <p className="text-[10px] font-medium text-emerald-600">+12 visitantes</p>
                      </div>
                      <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                          <CalendarCheck2 className="h-3.5 w-3.5 text-sky-600" />
                          Escalas
                        </div>
                        <p className="mt-1 text-lg font-extrabold text-slate-900">96%</p>
                        <p className="text-[10px] font-medium text-blue-600">PDF/PNG pronto</p>
                      </div>
                      <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-3">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#0f2f73]">
                          <Wallet className="h-3.5 w-3.5 text-blue-600" />
                          PIX 0%
                        </div>
                        <p className="mt-1 text-lg font-extrabold text-[#0f2f73]">R$ 18,4k</p>
                        <p className="text-[10px] font-medium text-blue-700">Direto na conta</p>
                      </div>
                    </div>

                    {/* Escala lista */}
                    <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-800">
                          Culto de Celebração · Domingo 19h
                        </span>
                        <span className="font-semibold text-blue-600">Louvor & Mídia</span>
                      </div>
                      <div className="mt-2.5 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                          <span className="font-medium text-slate-700">Ana Paula · Vocal</span>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Confirmada
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                          <span className="font-medium text-slate-700">Marcos Lima · Projeção</span>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Confirmado
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Flutuante: App Mobile PWA do Membro/Voluntário */}
              <div className="mt-4 rounded-2xl border border-blue-200/80 bg-[#0f2f73] p-4 text-white shadow-xl shadow-blue-950/25 sm:absolute sm:-bottom-7 sm:-right-4 sm:mt-0 sm:w-64">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-200">
                    <Smartphone className="h-3.5 w-3.5" />
                    App PWA do Voluntário
                  </span>
                  <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Instalável
                  </span>
                </div>
                <p className="mt-2 text-xs font-bold text-white">
                  Sua próxima escala: Domingo · 19h
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2 text-[10px] font-semibold">
                  <div className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2">
                    <QrCode className="h-3.5 w-3.5 text-sky-300" />
                    Carteirinha QR
                  </div>
                  <div className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2">
                    <Wallet className="h-3.5 w-3.5 text-emerald-300" />
                    Dízimo PIX
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
