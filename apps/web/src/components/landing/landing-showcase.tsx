'use client';

import { useState } from 'react';
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Globe,
  IdCard,
  Palette,
  QrCode,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type ShowcaseTab = 'secretaria' | 'escalas' | 'financeiro' | 'identidade';

const SHOWCASE_TABS: Array<{
  id: ShowcaseTab;
  label: string;
  shortLabel: string;
  icon: typeof Users;
}> = [
  {
    id: 'secretaria',
    label: 'Secretaria & Recepção',
    shortLabel: 'Secretaria',
    icon: Users,
  },
  {
    id: 'escalas',
    label: 'Ministérios, Escalas & Agenda',
    shortLabel: 'Escalas',
    icon: CalendarDays,
  },
  {
    id: 'financeiro',
    label: 'Tesouraria & PIX 0% Taxa',
    shortLabel: 'Financeiro',
    icon: Wallet,
  },
  {
    id: 'identidade',
    label: 'Identidade, App PWA & Site',
    shortLabel: 'App & Site',
    icon: Palette,
  },
];

const CHURCH_THEME_DEMOS = [
  { name: 'Igreja Graça (Azul)', hex: '#1d4ed8', bg: 'bg-blue-700', ring: 'ring-blue-300' },
  { name: 'Comunidade Vida (Esmeralda)', hex: '#047857', bg: 'bg-emerald-700', ring: 'ring-emerald-300' },
  { name: 'Batista Central (Vinho)', hex: '#9f1239', bg: 'bg-rose-800', ring: 'ring-rose-300' },
  { name: 'Igreja Luz (Âmbar)', hex: '#d97706', bg: 'bg-amber-600', ring: 'ring-amber-300' },
];

export function LandingShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('secretaria');
  const [demoThemeIndex, setDemoThemeIndex] = useState(0);

  const demoTheme = CHURCH_THEME_DEMOS[demoThemeIndex];

  return (
    <section id="funcionalidades" className="scroll-mt-20 bg-slate-50/80 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
            Ecossistema Completo One Elo
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Cada área da igreja conectada em um único painel
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Nada de planilhas soltas, grupos perdidos no WhatsApp ou taxas sobre dízimos. Veja
            o que já está pronto para sua comunidade usar hoje.
          </p>
        </div>

        {/* Seletor de áreas */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2">
          {SHOWCASE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition',
                  isActive
                    ? 'bg-[#0f2f73] text-white shadow-md shadow-blue-900/15'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-[#0f2f73]',
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Conteúdo interativo por área */}
        <div className="mt-8">
          {activeTab === 'secretaria' && (
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs md:col-span-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
                  <QrCode className="h-4 w-4" />
                  Acolhimento Inteligente
                </div>
                <h3 className="mt-2 text-xl font-bold text-slate-950">
                  Auto-cadastro de visitantes e novos membros via QR Code
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Exiba o QR Code da sua igreja no telão ou na recepção. Visitantes (ilimitados em
                  todos os planos) e pedidos de membresia entram direto na fila de triagem pastoral,
                  com detecção de duplicidade e geração de link de ativação no WhatsApp em 1 clique.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-blue-50/70 p-3.5">
                    <p className="text-xs font-bold text-[#0f2f73]">Ficha Completa</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Foto, cargo, matrícula, batismo, aniversário, tags e ministérios.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-blue-50/70 p-3.5">
                    <p className="text-xs font-bold text-[#0f2f73]">Triagem Pastoral</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Aprove visitantes e promova para membro ativo mantendo todo o histórico.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-blue-50/70 p-3.5">
                    <p className="text-xs font-bold text-[#0f2f73]">Aniversariantes</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Lembretes automáticos no painel e notificações Push para a comunidade.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-blue-200/80 bg-gradient-to-br from-[#0f2f73] to-blue-700 p-6 text-white shadow-md">
                <div>
                  <FileSpreadsheet className="h-8 w-8 text-sky-300" />
                  <h3 className="mt-4 text-lg font-bold">
                    Migre sua planilha atual em minutos
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-blue-100">
                    Baixe o modelo oficial, suba seu Excel ou CSV e confira a prévia inteligente
                    com detecção de nomes e CPFs duplicados antes de confirmar.
                  </p>
                </div>
                <p className="mt-6 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-sky-200">
                  Incluso a partir do plano Essencial · Apoio na migração no Profissional
                </p>
              </div>
            </div>
          )}

          {activeTab === 'escalas' && (
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs md:col-span-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
                  <CalendarDays className="h-4 w-4" />
                  Zero Conflitos de Voluntários
                </div>
                <h3 className="mt-2 text-xl font-bold text-slate-950">
                  Escalas inteligentes + PDF/PNG automático com a logo da igreja
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Monte escalas por ministério, função e segmento de culto. A One Elo avisa na hora
                  se o voluntário já está escalado em outro ministério no mesmo horário e gera artes
                  profissionais em PDF e PNG prontas para compartilhar — já incluso no plano Gratuito.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <p className="text-xs font-bold text-slate-900">Confirmação Mobile</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Voluntário confirma ou avisa ausência com 1 toque pelo celular.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <p className="text-xs font-bold text-slate-900">Agenda Sincronizada</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Botão direto para Google Agenda, Apple Calendar e Outlook.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <p className="text-xs font-bold text-slate-900">Alerta de Cancelamento</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Cancelou um evento? Notifique todos os envolvidos automaticamente.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs">
                <div>
                  <BellRing className="h-8 w-8 text-blue-600" />
                  <h3 className="mt-4 text-lg font-bold text-slate-950">
                    Notificações Push Automáticas
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Lembretes automáticos 24h antes da escala, avisos no dia do culto e comunicados
                    segmentados por ministério.
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Incluso em todos os planos (até no Gratuito)
                </span>
              </div>
            </div>
          )}

          {activeTab === 'financeiro' && (
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs md:col-span-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
                  <Wallet className="h-4 w-4" />
                  Transparência & 0% Comissão
                </div>
                <h3 className="mt-2 text-xl font-bold text-slate-950">
                  Tesouraria completa e Dízimos/Ofertas PIX direto na conta da igreja
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Registre entradas, saídas, contas recorrentes e parcelas com papéis financeiros
                  separados (Visualizador, Operador, Aprovador e Gestor). Receba dízimos via PIX
                  BRCode oficial sem intermediários: 100% cai direto na conta bancária da igreja.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-emerald-50/70 p-3.5 ring-1 ring-emerald-200/70">
                    <p className="text-xs font-bold text-emerald-900">PIX 0% Taxa</p>
                    <p className="mt-1 text-xs text-emerald-800/90">
                      App do membro, Site da igreja e modo Telão QR Code no culto.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-blue-50/70 p-3.5 ring-1 ring-blue-200/70">
                    <p className="text-xs font-bold text-[#0f2f73]">Comprovantes Seguros</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Membro anexa comprovante e tesouraria confere e aprova em fila dedicada.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <p className="text-xs font-bold text-slate-900">Extrato PDF Oficial</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Prestação de contas pronta em PDF com filtros por período, categoria e evento.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-blue-200/80 bg-gradient-to-br from-[#0f2f73] to-blue-700 p-6 text-white shadow-md">
                <div>
                  <ShieldCheck className="h-8 w-8 text-sky-300" />
                  <h3 className="mt-4 text-lg font-bold">
                    Governança Financeira de Verdade
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-blue-100">
                    Quem administra a secretaria não precisa enxergar o saldo financeiro sem
                    permissão explícita. Tudo auditado com trilha completa.
                  </p>
                </div>
                <p className="mt-6 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-sky-200">
                  Disponível a partir do plano Essencial (R$ 89/mês ou R$ 74/mês no anual)
                </p>
              </div>
            </div>
          )}

          {activeTab === 'identidade' && (
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs md:col-span-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
                  <Palette className="h-4 w-4" />
                  A Marca da Sua Igreja em Destaque
                </div>
                <h3 className="mt-2 text-xl font-bold text-slate-950">
                  App PWA instalável, Carteirinha Digital e Site com Domínio Próprio
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Cada igreja personaliza sua própria cor e logo no App PWA, no login, na
                  Carteirinha Digital estilo CNH com QR Code validável e no Portal Público com
                  notícias, programação de cultos e domínio próprio (<code>suaigreja.com.br</code>).
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <Smartphone className="h-4 w-4 text-blue-600" />
                    <p className="mt-2 text-xs font-bold text-slate-900">App PWA Leve</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Instala direto no Android e iOS com o ícone da igreja, sem ocupar memória.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <IdCard className="h-4 w-4 text-blue-600" />
                    <p className="mt-2 text-xs font-bold text-slate-900">Carteirinha + Lote A4</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Carteirinha digital individual com QR Code ou folha A4 pronta para gráfica.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <Globe className="h-4 w-4 text-blue-600" />
                    <p className="mt-2 text-xs font-bold text-slate-900">Site + SSL Automático</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Portal integrado à agenda e ao PIX, com suporte a domínio próprio.
                    </p>
                  </div>
                </div>
              </div>

              {/* Simulador interativo de cor da igreja */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Experimente: cada igreja com sua cor
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {CHURCH_THEME_DEMOS.map((item, idx) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setDemoThemeIndex(idx)}
                      className={cn(
                        'h-7 w-7 rounded-full transition',
                        item.bg,
                        demoThemeIndex === idx ? `ring-2 ring-offset-2 ${item.ring}` : 'opacity-70 hover:opacity-100',
                      )}
                      aria-label={`Simular cor ${item.name}`}
                    />
                  ))}
                </div>

                <div
                  className="mt-4 overflow-hidden rounded-2xl border border-slate-200 shadow-xs"
                  style={{ borderTopWidth: '4px', borderTopColor: demoTheme.hex }}
                >
                  <div className="bg-slate-950 p-4 text-white">
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: demoTheme.hex }}
                    >
                      Portal da Igreja
                    </span>
                    <p className="mt-2 text-sm font-bold">{demoTheme.name}</p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      App PWA, Login, Site Público e Carteirinha adaptados com contraste automático.
                    </p>
                    <div
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: demoTheme.hex }}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Acessar Comunidade
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
