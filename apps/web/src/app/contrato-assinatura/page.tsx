import Link from 'next/link';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { SUBSCRIPTION_CONTRACT_VERSION } from '@/lib/billing';

export default function ContratoAssinaturaPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                Contrato de Licenciamento de Uso SaaS — One Elo
              </h1>
              <p className="text-xs text-slate-500">
                Versão {SUBSCRIPTION_CONTRACT_VERSION} • Vigente a partir de Dezembro de 2026
              </p>
            </div>
          </div>
          <Link
            href="/configuracoes/assinatura"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao painel
          </Link>
        </div>

        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Este documento consolida as condições comerciais, operacionais e de privacidade (LGPD) aplicáveis à contratação dos planos pagos do <strong>One Elo</strong>, firmado com <strong>Messias do Nascimento Júnior</strong>, inscrito no CPF sob o nº 031.938.503-57, residente em Fortaleza/CE, desenvolvedor e detentor dos direitos do software One Elo.
          </p>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">1. Objeto e Licenciamento</h2>
            <p>
              <strong>Messias do Nascimento Júnior</strong>, inscrito no CPF sob o nº 031.938.503-57, residente em Fortaleza/CE, desenvolvedor e detentor dos direitos do software One Elo (doravante denominada Contratada), concede à igreja/instituição contratante licença de uso não exclusiva, intransferível e revogável do software One Elo em nuvem (SaaS), conforme os recursos e limites do plano selecionado (Essencial ou Profissional).
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">2. Planos, Ciclos e Pagamento</h2>
            <p>
              As assinaturas podem ser contratadas em ciclo mensal (sem fidelidade obrigatória) ou anual (com desconto promocional vigente). Os pagamentos são processados via gateway parceiro (Asaas) por PIX, Boleto Bancário ou Cartão de Crédito. A liberação dos recursos pagos ocorre após confirmação da compensação bancária.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">3. Ausência de Intermediação sobre Dízimos e Ofertas</h2>
            <p>
              O One Elo fornece exclusivamente ferramentas administrativas e de exibição de chave PIX própria da igreja. A plataforma <strong>não intermedeia, custodia, recebe ou retém</strong> valores de dízimos, ofertas ou doações destinados à contratante.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">4. Proteção de Dados e LGPD (Lei nº 13.709/2018)</h2>
            <p>
              A contratante atua como Controladora dos dados de seus membros, líderes e lançamentos financeiros, cabendo à plataforma o papel de Operadora, adotando isolamento lógico multi-tenant, controles de acesso (RBAC) e trilha de auditoria.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">5. Inadimplência, Carência e Preservação de Dados</h2>
            <p>
              Em caso de atraso na renovação, é concedido prazo de carência de <strong>7 (sete) dias corridos</strong> com aviso no painel administrativo. Persistindo a pendência após a carência, a assinatura é suspensa para os limites do plano Gratuito, <strong>preservando integralmente</strong> todos os dados cadastrados até a regularização da fatura pendente.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">6. Cancelamento</h2>
            <p>
              O cancelamento pode ser solicitado a qualquer momento diretamente no painel administrativo, mantendo o acesso ao plano contratado até o término do ciclo já pago, sem multas rescisórias no ciclo mensal. No ciclo anual (com desconto promocional), o cancelamento interrompe a renovação automática para o período seguinte, mantendo o acesso ativo até o encerramento dos 12 meses contratados, sem reembolso proporcional após o prazo legal de 7 (sete) dias de arrependimento. Ao fim do período pago, a conta retorna automaticamente ao plano Gratuito com preservação dos dados.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">7. Suporte e Disponibilidade</h2>
            <p>
              O suporte técnico é prestado em dias úteis, em horário comercial (08h às 18h, horário de Brasília), pelos canais oficiais da plataforma.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">8. Foro</h2>
            <p>
              Fica eleito o foro da Comarca de Fortaleza/CE para dirimir quaisquer dúvidas oriundas deste contrato.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
