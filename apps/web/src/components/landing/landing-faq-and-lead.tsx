'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  Mail,
  MessageCircle,
  Send,
} from 'lucide-react';
import { api, HttpError } from '@/lib/api';
import { buildCommercialWhatsappUrl, getPlanLabel } from '@/lib/plans-catalog';
import { cn } from '@/lib/utils';
import type { BillingCycle, Plano, PlatformContact } from '@/types';

const FAQ_ITEMS = [
  {
    question: 'Tem fidelidade ou multa de cancelamento?',
    answer:
      'Não. Nos planos mensais (Essencial e Profissional) você não tem fidelidade obrigatória nem multa de cancelamento. Já o plano anual é opcional para igrejas que preferem economizar cerca de 17% (~2 meses grátis).',
  },
  {
    question: 'A One Elo cobra porcentagem sobre dízimos e ofertas no PIX?',
    answer:
      'Zero! A One Elo gera o QR Code PIX (BRCode) oficial direto para a chave bancária da sua igreja. O dinheiro cai 100% direto na conta da igreja, sem intermediação financeira e sem taxas ocultas.',
  },
  {
    question: 'Os membros precisam baixar aplicativo pesado na loja?',
    answer:
      'Não. A One Elo usa tecnologia App PWA: o membro acessa pelo navegador ou instala o ícone com a logo e as cores da sua igreja na tela inicial do Android ou iPhone em segundos, com suporte a notificações Push.',
  },
  {
    question: 'Consigo trazer os dados da minha planilha atual?',
    answer:
      'Sim! A partir do plano Essencial você baixa nossa planilha modelo, importa seus membros em Excel ou CSV com pré-validação e detecção de duplicidades. No plano Profissional nossa equipe também auxilia na migração.',
  },
  {
    question: 'O que acontece quando minha igreja passar de 50 membros no plano Gratuito?',
    answer:
      'Nenhum dado é apagado e visitantes continuam ilimitados. Quando você atingir 50 membros ativos, o painel avisará que é hora de migrar para o plano Essencial (até 200 membros) ou Profissional (ilimitado), preservando todo o seu histórico.',
  },
  {
    question: 'Posso usar o domínio próprio da minha igreja?',
    answer:
      'Sim! No plano Profissional você conecta o domínio oficial da sua igreja (como suaigreja.com.br) com certificado SSL automático, mantendo o portal público, notícias e link de cadastro sob o endereço próprio da comunidade.',
  },
];

export function LandingFaqAndLead({ contact }: { contact: PlatformContact }) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [nome, setNome] = useState('');
  const [nomeIgreja, setNomeIgreja] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [planoInteresse, setPlanoInteresse] = useState<Plano>('PROFISSIONAL');
  const [ciclo, setCiclo] = useState<BillingCycle>('ANUAL');
  const [mensagem, setMensagem] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    function handlePlanSelect(event: Event) {
      const custom = event as CustomEvent<{ plano?: Plano; ciclo?: BillingCycle }>;
      if (custom.detail?.plano) {
        setPlanoInteresse(custom.detail.plano);
      }
      if (custom.detail?.ciclo) {
        setCiclo(custom.detail.ciclo);
      }
      setSubmitted(false);
    }

    window.addEventListener('oneelo:select-plan', handlePlanSelect);
    return () => {
      window.removeEventListener('oneelo:select-plan', handlePlanSelect);
    };
  }, []);

  const whatsappDirectUrl = buildCommercialWhatsappUrl({
    whatsapp: contact.commercialWhatsapp,
    template: contact.whatsappGreetingTemplate,
    plano: planoInteresse,
    ciclo,
    igreja: nomeIgreja || 'minha igreja',
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.post('/api/leads', {
        nome: nome.trim(),
        email: email.trim(),
        telefone: telefone.trim() || undefined,
        nomeIgreja: nomeIgreja.trim() || undefined,
        planoInteresse,
        ciclo,
        mensagem: mensagem.trim() || undefined,
        website,
      });
      setSubmitted(true);
      setNome('');
      setNomeIgreja('');
      setEmail('');
      setTelefone('');
      setMensagem('');
    } catch (err) {
      if (err instanceof HttpError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Não foi possível enviar sua mensagem. Tente novamente em instantes.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bg-slate-50/90 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
          {/* FAQ */}
          <div id="faq" className="scroll-mt-24 lg:col-span-6">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              Perguntas Frequentes
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Respostas diretas, sem letras miúdas
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Tudo o que pastores, secretarias e tesoureiros perguntam antes de migrar para a
              One Elo.
            </p>

            <div className="mt-6 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.question}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-slate-900 transition hover:text-[#0f2f73]"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-blue-600 transition-transform',
                          isOpen && 'rotate-180',
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate-100 px-5 pb-4 pt-3 text-sm leading-relaxed text-slate-600">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Formulário Comercial / Contato */}
          <div id="contato" className="scroll-mt-24 lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
                Atendimento Comercial One Elo
              </p>
              <h3 className="mt-1.5 text-xl font-extrabold text-slate-950 sm:text-2xl">
                Quer ajuda para escolher ou migrar sua igreja?
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Fale com nossa equipe comercial ou deixe seus dados abaixo para receber retorno
                rápido sobre os planos {getPlanLabel('BASICO')} e {getPlanLabel('PROFISSIONAL')}.
              </p>

              {whatsappDirectUrl && (
                <div className="mt-5">
                  <a
                    href={whatsappDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Conversar agora no WhatsApp Comercial
                  </a>
                </div>
              )}

              {submitted ? (
                <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    <div>
                      <p className="font-bold">Mensagem enviada com sucesso!</p>
                      <p className="mt-1 text-emerald-800">
                        Recebemos seu interesse na One Elo. Nossa equipe comercial entrará em
                        contato em breve.
                      </p>
                      <button
                        type="button"
                        onClick={() => setSubmitted(false)}
                        className="mt-3 text-xs font-bold text-emerald-900 underline"
                      >
                        Enviar outra mensagem
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  {/* Honeypot silencioso */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden opacity-0"
                  >
                    <label htmlFor="lead-website">Website</label>
                    <input
                      id="lead-website"
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Seu Nome *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        placeholder="Pastor ou responsável"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Nome da Igreja
                      </label>
                      <input
                        type="text"
                        value={nomeIgreja}
                        onChange={(e) => setNomeIgreja(e.target.value)}
                        placeholder="Ex: Igreja Batista Central"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        E-mail *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="contato@suaigreja.org"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        WhatsApp
                      </label>
                      <input
                        type="text"
                        value={telefone}
                        onChange={(e) => setTelefone(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Plano de Interesse
                      </label>
                      <select
                        value={planoInteresse}
                        onChange={(e) => setPlanoInteresse(e.target.value as Plano)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="PROFISSIONAL">Profissional (Ilimitado)</option>
                        <option value="BASICO">Essencial (até 200 membros)</option>
                        <option value="GRATUITO">Gratuito / Dúvida Geral</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Ciclo Preferido
                      </label>
                      <select
                        value={ciclo}
                        onChange={(e) => setCiclo(e.target.value as BillingCycle)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="ANUAL">Anual (~17% off)</option>
                        <option value="MENSAL">Mensal (sem fidelidade)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Como podemos ajudar?
                    </label>
                    <textarea
                      rows={3}
                      value={mensagem}
                      onChange={(e) => setMensagem(e.target.value)}
                      placeholder="Conte um pouco sobre sua igreja (quantidade aproximada de membros, se já usa planilhas...)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  {errorMsg && (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0f2f73] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Enviar Solicitação Comercial
                  </button>

                  {contact.commercialEmail && (
                    <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
                      <Mail className="h-3.5 w-3.5 text-blue-600" />
                      Ou envie e-mail para{' '}
                      <a
                        href={`mailto:${contact.commercialEmail}`}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        {contact.commercialEmail}
                      </a>
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
