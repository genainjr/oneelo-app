import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Termos de Uso — One Elo',
  description:
    'Termos de Uso da plataforma One Elo (Lookup Labs) para gestão de comunidades e igrejas, planos, limites, política de downgrade e responsabilidades.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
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
              Início
            </Link>
            <Link
              href="/signup"
              className="rounded-xl bg-[#0f2f73] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              Começar Grátis
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <FileText className="h-3.5 w-3.5" />
            Versão 2026-11-30
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0f2f73]">
            Termos de Uso — One Elo
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Última atualização: 30 de novembro de 2026 · Operado por Lookup Labs Tecnologia
          </p>

          <div className="mt-8 space-y-7 text-sm leading-relaxed text-slate-700">
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">1. Objeto e Aceitação</h2>
              <p>
                Estes Termos de Uso regulam o acesso e a utilização da plataforma{' '}
                <strong>One Elo</strong>, um software como serviço (SaaS) desenvolvido pela{' '}
                <strong>Lookup Labs</strong> para apoiar a gestão administrativa, ministerial,
                financeira e de comunicação de comunidades e igrejas. Ao criar uma conta em{' '}
                <code>/signup</code> ou utilizar o sistema, o representante declara possuir
                autorização da comunidade para aceitar estes Termos e a{' '}
                <Link href="/privacy" className="font-semibold text-blue-700 underline">
                  Política de Privacidade
                </Link>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                2. Planos, Limites e Transparência Comercial
              </h2>
              <p>
                A One Elo oferece os planos <strong>Gratuito</strong> (permanente, para até 50
                membros ativos, visitantes ilimitados, até 2 gestores e até 3 ministérios ativos),{' '}
                <strong>Essencial</strong> (até 250 membros ativos, até 10 gestores, ministérios
                ilimitados, financeiro, PIX, central de documentos e site da comunidade) e{' '}
                <strong>Profissional</strong> (membros, gestores e ministérios ilimitados, domínio
                próprio com SSL, cor HEX personalizada e lote A4 de carteirinhas).
              </p>
              <p>
                Os planos mensais não possuem fidelidade obrigatória nem multa de cancelamento.
                Planos anuais oferecem desconto promocional conforme tabela vigente na página
                inicial. A One Elo não cobra comissão ou taxa percentual sobre dízimos e ofertas
                recebidos via PIX diretamente na conta bancária da igreja.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                3. Política de Downgrade (Soft-Lock sem Perda de Dados)
              </h2>
              <p>
                Caso a comunidade migre para um plano inferior, nenhum registro histórico (membros,
                lançamentos financeiros, escalas ou documentos) é apagado automaticamente. Recursos
                exclusivos do plano superior são pausados com segurança:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  Cotas de novos cadastros voltam ao limite do plano atual, preservando a leitura e
                  exportação em CSV dos dados existentes.
                </li>
                <li>
                  Temas visuais já aplicados e a validação pública via QR Code de carteirinhas já
                  emitidas permanecem funcionais, restringindo-se apenas novas alterações ou novas
                  emissões.
                </li>
                <li>
                  Site da comunidade público, domínio próprio e exibição de chave PIX são pausados
                  enquanto o plano atual não contemplar tais módulos.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                4. Responsabilidades da Comunidade e Conduta de Uso
              </h2>
              <p>
                Cada comunidade ou igreja atua em ambiente logicamente isolado (multi-tenant) e é
                responsável pelas informações inseridas, pela gestão de permissões de seus
                administradores e colaboradores, bem como pela base legal perante seus membros e
                visitantes no âmbito da LGPD. É vedado utilizar a plataforma para envio de spam,
                armazenamento de conteúdo ilícito ou tentativas de acesso indevido a ambientes de
                terceiros.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                5. Propriedade Intelectual e Disponibilidade
              </h2>
              <p>
                O código-fonte, layout, marca <strong>One Elo</strong> e infraestrutura pertencem à
                Lookup Labs. Os dados, logotipos, fotos e textos cadastrados pertencem
                integralmente à própria comunidade ou igreja. Empregamos boas práticas de segurança,
                backups e monitoramento contínuo para manter a plataforma disponível e segura.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">6. Disposições Gerais e Foro</h2>
              <p>
                Estes Termos podem ser atualizados para refletir evoluções funcionais ou legais, com
                registro de versão e data. Fica eleito o foro da comarca da sede da Lookup Labs no
                Brasil, ressalvados os direitos assegurados por lei.
              </p>
            </section>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Conformidade LGPD e transparência contratual
            </span>
            <Link
              href="/privacy"
              className="font-semibold text-blue-700 hover:underline"
            >
              Ler Política de Privacidade →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
