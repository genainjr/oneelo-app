export const CONTRACT_PROVIDER_INFO = {
  name: 'Messias do Nascimento Júnior',
  cpf: '031.938.503-57',
  location: 'Fortaleza/CE',
  brand: 'One Elo (by Lookup Labs)',
};

export interface ContractClause {
  number: string;
  title: string;
  paragraphs: string[];
}

export const CONTRACT_CLAUSES: ContractClause[] = [
  {
    number: '1',
    title: 'Objeto, Licenciamento e Faixas de Membros',
    paragraphs: [
      'A CONTRATADA concede à CONTRATANTE licença de uso não exclusiva, intransferível e revogável do software One Elo em nuvem (SaaS), conforme os recursos e limites do plano contratado.',
      'Os planos obedecem às faixas vigentes: Gratuito (até 50 membros ativos), Essencial (até 200 membros ativos) e Profissional (membros ilimitados), ou outra faixa contratada expressamente. Ao atingir o limite de membros ativos do plano, apenas novos cadastros acima da cota ficam bloqueados até o upgrade, sem qualquer perda ou exclusão dos dados já existentes.',
    ],
  },
  {
    number: '2',
    title: 'Planos, Modalidade Anual Parcelada e Pagamento',
    paragraphs: [
      'As assinaturas podem ser contratadas em ciclo Mensal (sem fidelidade obrigatória) ou em Plano Anual.',
      'O Plano Anual possui vigência de 12 (doze) meses, podendo ser pago à vista (via PIX, Boleto ou Cartão de Crédito, com renovação anual) ou parcelado em até 12 (doze) parcelas mensais sem juros via cartão de crédito (sem renovação automática ao término dos 12 meses), mantendo em qualquer hipótese a natureza de contratação anual.',
      'Os pagamentos são processados por gateway parceiro (Asaas), ocorrendo a liberação ou renovação dos recursos pagos após a confirmação da compensação bancária.',
    ],
  },
  {
    number: '3',
    title: 'Escopo de Implantação, Suporte Técnico e Consultoria Externa',
    paragraphs: [
      'Estão inclusos na assinatura do One Elo: (i) suporte técnico remoto em dias úteis, em horário comercial (08h às 18h, horário de Brasília), pelos canais oficiais da plataforma; (ii) importação inicial única da base de membros via planilha padronizada fornecida pela igreja, com prazo de execução de até 10 (dez) dias úteis após o envio válido; e (iii) 1 (uma) sessão remota inicial de orientação de até 30 (trinta) minutos.',
      'Consultoria administrativa, desenho de processos internos, gestão operacional contínua de escalas/cadastros ou treinamentos presenciais não fazem parte da assinatura do One Elo, podendo ser contratados à parte diretamente com consultores parceiros independentes.',
    ],
  },
  {
    number: '4',
    title: 'Ausência de Intermediação sobre Dízimos e Ofertas',
    paragraphs: [
      'O One Elo fornece exclusivamente ferramentas administrativas de gestão e exibição da chave PIX própria da igreja. A plataforma não intermedeia, custodia, recebe ou retém valores de dízimos, ofertas ou doações destinados à CONTRATANTE.',
    ],
  },
  {
    number: '5',
    title: 'Proteção de Dados (LGPD) e Propriedade da Base',
    paragraphs: [
      'Nos termos da Lei nº 13.709/2018 (LGPD), a CONTRATANTE atua como Controladora dos dados pessoais de seus membros, líderes e lançamentos financeiros, cabendo à Lookup Labs / One Elo o papel de Operadora, com isolamento lógico multi-tenant, controle de acesso (RBAC) e trilha de auditoria.',
      'A base de dados pertence integralmente à CONTRATANTE, sendo garantida a possibilidade de exportação dos registros pelas ferramentas disponíveis no plano contratado.',
    ],
  },
  {
    number: '6',
    title: 'Inadimplência, Carência e Preservação de Dados',
    paragraphs: [
      'Em caso de atraso na renovação, é concedido prazo de carência de 7 (sete) dias corridos com aviso no painel administrativo. Persistindo a pendência após a carência, a assinatura é suspensa para os limites do plano Gratuito, preservando integralmente todos os dados cadastrados até a regularização da fatura pendente.',
    ],
  },
  {
    number: '7',
    title: 'Cancelamento, Arrependimento e Retenção de Dados',
    paragraphs: [
      'Fica garantido o direito de arrependimento de 7 (sete) dias corridos a contar da primeira contratação paga. No ciclo mensal, o cancelamento pode ser solicitado a qualquer momento sem fidelidade, mantendo o acesso até o fim do período já pago. No Plano Anual, o cancelamento interrompe a renovação automática para o período seguinte, mantendo o acesso ativo até o encerramento dos 12 meses contratados, sem reembolso proporcional após o prazo legal de 7 dias.',
      'Após eventual encerramento da conta ou retorno ao plano gratuito, os dados permanecem disponíveis para exportação por 30 (trinta) dias corridos.',
    ],
  },
  {
    number: '8',
    title: 'Foro',
    paragraphs: [
      'Fica eleito o foro da Comarca de Fortaleza/CE para dirimir quaisquer dúvidas ou controvérsias oriundas deste contrato.',
    ],
  },
];
