import Link from 'next/link';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { SUBSCRIPTION_CONTRACT_VERSION } from '@/lib/billing-utils';
import { ContractDynamicHeader } from '@/components/billing/contract-dynamic-header';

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
            Este documento consolida as condições comerciais, operacionais e de privacidade (LGPD) aplicáveis à contratação dos planos pagos do <strong>One Elo</strong> (<em>by Lookup Labs</em>), firmado com <strong>Messias do Nascimento Júnior</strong>, inscrito no CPF sob o nº 031.938.503-57, residente em Fortaleza/CE, desenvolvedor e detentor dos direitos do software One Elo.
          </p>
        </div>

        <ContractDynamicHeader />

        <div className="space-y-5 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              1. Objeto, Licenciamento e Faixas de Membros
            </h2>
            <p>
              <strong>Messias do Nascimento Júnior</strong>, inscrito no CPF sob o nº 031.938.503-57, residente em Fortaleza/CE, desenvolvedor e detentor dos direitos do software One Elo (doravante denominada CONTRATADA), concede à CONTRATANTE licença de uso não exclusiva, intransferível e revogável do software One Elo em nuvem (SaaS), conforme os recursos e limites do plano selecionado.
            </p>
            <p className="mt-2">
              Os planos obedecem às faixas vigentes: Gratuito (até 50 membros ativos), Essencial (até 200 membros ativos) e Profissional (membros ilimitados), ou outra faixa contratada expressamente. Ao atingir o limite de membros ativos, apenas novos cadastros acima da cota ficam bloqueados até o upgrade, sem qualquer perda dos dados existentes.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              2. Planos, Modalidade Anual Parcelada e Pagamento
            </h2>
            <p>
              As assinaturas podem ser contratadas em ciclo mensal (sem fidelidade obrigatória) ou em Plano Anual. O <strong>Plano Anual</strong> possui vigência de 12 (doze) meses, podendo ser pago à vista (via PIX, Boleto ou Cartão de Crédito, com renovação anual) ou <strong>parcelado em até 12 parcelas mensais sem juros via cartão de crédito</strong> (modalidade sem renovação automática ao término dos 12 meses), mantendo a natureza de contratação anual.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              3. Escopo de Implantação, Suporte Técnico e Consultoria Externa
            </h2>
            <p>
              Estão inclusos na assinatura: suporte técnico remoto em dias úteis (08h às 18h, horário de Brasília) pelos canais oficiais, <strong>importação inicial única</strong> da base de membros via planilha padronizada fornecida pela igreja (prazo de até 10 dias úteis após envio válido) e <strong>1 (uma) sessão remota inicial de orientação de até 30 minutos</strong>.
            </p>
            <p className="mt-2">
              Fica explícito que <strong>consultoria administrativa, desenho de processos internos, gestão operacional contínua de escalas/cadastros ou treinamentos presenciais não fazem parte da assinatura do One Elo</strong>, podendo ser contratados à parte diretamente com consultores parceiros independentes.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              4. Ausência de Intermediação sobre Dízimos e Ofertas
            </h2>
            <p>
              O One Elo fornece exclusivamente ferramentas administrativas e de exibição de chave PIX própria da igreja. A plataforma <strong>não intermedeia, custodia, recebe ou retém</strong> valores de dízimos, ofertas ou doações destinados à CONTRATANTE.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              5. Proteção de Dados (LGPD) e Propriedade da Base
            </h2>
            <p>
              Nos termos da Lei nº 13.709/2018 (LGPD), a CONTRATANTE atua como <strong>Controladora</strong> dos dados de seus membros, líderes e lançamentos financeiros, cabendo à Lookup Labs / One Elo o papel de <strong>Operadora</strong>, com isolamento lógico multi-tenant, controle de acesso (RBAC) e trilha de auditoria. A base de dados pertence integralmente à igreja, com garantia de exportação.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              6. Inadimplência, Carência e Preservação de Dados
            </h2>
            <p>
              Em caso de atraso na renovação, é concedido prazo de carência de <strong>7 (sete) dias corridos</strong> com aviso no painel administrativo. Persistindo a pendência após a carência, a assinatura é suspensa para os limites do plano Gratuito, <strong>preservando integralmente</strong> todos os dados cadastrados até a regularização da fatura pendente.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              7. Cancelamento, Arrependimento e Retenção de Dados
            </h2>
            <p>
              Fica garantido o direito de arrependimento de 7 (sete) dias corridos na primeira contratação. O cancelamento no ciclo mensal pode ser solicitado a qualquer momento sem fidelidade, mantendo o acesso até o término do ciclo já pago. No Plano Anual, o cancelamento interrompe a renovação automática para o período seguinte, mantendo o acesso ativo até o encerramento dos 12 meses contratados, sem reembolso proporcional após os 7 dias legais. Após eventual encerramento, os dados ficam disponíveis para exportação por <strong>30 (trinta) dias corridos</strong>.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 text-base font-semibold text-slate-900">
              8. Foro
            </h2>
            <p>
              Fica eleito o foro da Comarca de Fortaleza/CE para dirimir quaisquer dúvidas oriundas deste contrato.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
