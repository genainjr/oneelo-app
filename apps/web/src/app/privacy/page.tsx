import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Política de Privacidade e LGPD — One Elo',
  description:
    'Saiba como a One Elo (Lookup Labs) coleta, protege e trata dados pessoais em conformidade com a Lei Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018).',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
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
            <Lock className="h-3.5 w-3.5" />
            LGPD · Lei nº 13.709/2018
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0f2f73]">
            Política de Privacidade — One Elo
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Última atualização: 30 de novembro de 2026 · Operado por Lookup Labs Tecnologia
          </p>

          <div className="mt-8 space-y-7 text-sm leading-relaxed text-slate-700">
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                1. Papéis no Tratamento de Dados (Controladora × Operadora)
              </h2>
              <p>
                Em conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº
                13.709/2018):
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>A Comunidade ou Igreja contratante atua como Controladora</strong> dos
                  dados cadastrais de seus membros, visitantes, voluntários e registros financeiros
                  internos.
                </li>
                <li>
                  <strong>A One Elo (Lookup Labs) atua como Operadora</strong> desses dados para
                  prestação do serviço SaaS, e como Controladora apenas dos dados da conta do
                  administrador responsável, logs de segurança e solicitações comerciais enviadas
                  diretamente à plataforma.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                2. Dados Coletados e Bases Legais
              </h2>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong>Cadastro da comunidade e do administrador:</strong> nome, slug, nome
                  completo, e-mail, WhatsApp, senha criptografada (bcrypt), data/hora e versão do
                  aceite dos Termos e endereço IP (Base legal: execução de contrato e cumprimento de
                  obrigação legal/segurança).
                </li>
                <li>
                  <strong>Dados operacionais da comunidade:</strong> informações de membros,
                  visitantes, escalas, ministérios e contribuições inseridas pela gestão ou via
                  formulário público com consentimento explícito do titular.
                </li>
                <li>
                  <strong>Proteção anti-abuso e cookies essenciais:</strong> cookies estritamente
                  necessários de autenticação HTTP-only (<code>access_token</code>), preferência de
                  idioma e verificação anti-bot (Cloudflare Turnstile) para prevenir fraudes.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                3. Isolamento Multi-Tenant e Segurança
              </h2>
              <p>
                A plataforma aplica isolamento lógico estrito por <code>tenantId</code> em todas as
                consultas e arquivos, transmissão criptografada via HTTPS/TLS, senhas protegidas por
                hash forte, controle de acesso baseado em papéis (RBAC), rate limiting e trilha de
                auditoria (<code>AuditLog</code>) para ações críticas. Comprovantes financeiros e
                documentos privados utilizam URLs assinadas de curta duração.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                4. Compartilhamento e Suboperadores
              </h2>
              <p>
                A One Elo <strong>nunca vende nem comercializa dados pessoais</strong>. O
                processamento utiliza apenas provedores estritamente necessários à operação técnica
                (hospedagem web/API, banco de dados PostgreSQL, armazenamento de arquivos e proteção
                Cloudflare Turnstile), todos sujeitos a padrões adequados de segurança.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                5. Direitos dos Titulares (Art. 18 da LGPD)
              </h2>
              <p>
                Titulares podem solicitar confirmação de tratamento, acesso, correção, portabilidade
                ou eliminação de seus dados pessoais. Membros e visitantes devem direcionar pedidos
                relativos ao rol da comunidade diretamente à secretaria local (Controladora);
                administradores podem acionar nossa equipe de privacidade pelos canais comerciais
                oficiais informados na página inicial da One Elo.
              </p>
            </section>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Seus dados pertencem 100% à sua comunidade
            </span>
            <Link href="/terms" className="font-semibold text-blue-700 hover:underline">
              ← Voltar aos Termos de Uso
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
