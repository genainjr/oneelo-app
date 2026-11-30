import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { PlatformContact } from '@/types';

export function LandingFooter({ contact }: { contact: PlatformContact }) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200 bg-[#0a1d4a] text-blue-100">
      {/* CTA Final */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-12 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              Pronto para organizar sua comunidade ou igreja com a One Elo?
            </h2>
            <p className="mt-1.5 text-sm text-blue-200">
              Comece hoje no plano Gratuito permanente (até 50 membros ativos) em menos de 1
              minuto.
            </p>
          </div>
          <Link
            href="/comecar"
            className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-[#0f2f73] shadow-md transition hover:bg-sky-50"
          >
            Começar Grátis
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Links + Lookup Labs */}
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.jpg"
                alt="One Elo"
                className="h-9 w-9 rounded-xl object-cover ring-1 ring-white/20"
              />
              <span className="text-lg font-extrabold text-white">One Elo</span>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-blue-200/90">
              Plataforma moderna de gestão para comunidades e igrejas: secretaria, ministérios,
              escalas, agenda, tesouraria com PIX 0% taxa, app PWA e site da comunidade.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-[11px] text-blue-300">Desenvolvido por</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/LogoLookupLabs.png"
                alt="Lookup Labs"
                className="h-6 w-auto rounded bg-white/95 px-2 py-0.5 object-contain"
              />
            </div>
          </div>

          <div className="md:col-span-3 space-y-2 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Plataforma
            </p>
            <ul className="space-y-1.5 text-xs text-blue-200">
              <li>
                <a href="#funcionalidades" className="hover:text-white">
                  Funcionalidades
                </a>
              </li>
              <li>
                <a href="#planos" className="hover:text-white">
                  Planos e Preços
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-white">
                  Perguntas Frequentes
                </a>
              </li>
              <li>
                <Link href="/comecar" className="hover:text-white">
                  Criar Conta Grátis
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-white">
                  Acessar Minha Conta (Entrar)
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Institucional e LGPD
            </p>
            <ul className="space-y-1.5 text-xs text-blue-200">
              <li>
                <Link href="/termos" className="hover:text-white">
                  Termos de Uso
                </Link>
              </li>
              <li>
                <Link href="/privacidade" className="hover:text-white">
                  Política de Privacidade (LGPD)
                </Link>
              </li>
              {contact.commercialEmail && (
                <li>
                  <a
                    href={`mailto:${contact.commercialEmail}`}
                    className="hover:text-white"
                  >
                    {contact.commercialEmail}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-white/10 pt-6 text-center text-xs text-blue-300/80 sm:text-left">
          © {year} One Elo — Lookup Labs Tecnologia. Todos os direitos reservados.
        </div>
      </div>
    </footer>
  );
}
