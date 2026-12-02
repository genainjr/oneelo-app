# Backlog - Exportação para Excel (.xlsx) além de CSV

### FT-024 Habilitar Exportação para Excel (`.xlsx`) nas Telas de Exportação

- **Prioridade**: alta (quick win de alto valor para secretaria, tesouraria e liderança)
- **Status**: implementado (`feature/exportacao-excel-xlsx` — plano [exportacao-excel-xlsx-plan.md](../plans/exportacao-excel-xlsx-plan.md))
- **Fase**: evolução da experiência de exportação (atualiza o `EXPORT_STANDARD.md` e remove o badge `"Em breve"` de Excel na Landing Page)
- **Categoria**: produto / UX / ODS / exportação
- **Esforço estimado**: baixo a médio

---

## 1. Contexto e Diagnóstico Atual

Hoje, cinco módulos do sistema compartilham o componente `ExportShell` (`apps/web/src/components/app/export-shell.tsx`) e o hook `useExport` (`apps/web/src/hooks/use-export.ts`) para exportação tabular em `.csv` via `downloadCsv` (`apps/web/src/lib/csv.ts`):

1. `/membros/exportacao` (`apps/web/src/app/(dashboard)/membros/exportacao/page.tsx`)
2. `/ministerios/exportacao` (`apps/web/src/app/(dashboard)/ministerios/exportacao/page.tsx`)
3. `/escalas/exportacao` (`apps/web/src/app/(dashboard)/escalas/exportacao/page.tsx`)
4. `/agenda/exportacao` (`apps/web/src/app/(dashboard)/agenda/exportacao/page.tsx`)
5. `/financeiro/exportacao` (`apps/web/src/app/(dashboard)/financeiro/exportacao/page.tsx`)

Pontos identificados na base atual:
- O `ExportShell` ainda exibe o radio button **`XLSX (em breve)`** desabilitado ao lado de `CSV` (linhas 57–60) e o botão fixo `"Exportar CSV"`.
- A governança de planos (`FT-025`) já definiu a capacidade `exportXlsx` em `apps/api/src/common/utils/tenant-plan.ts` (`false` no `GRATUITO`, `true` no `Essencial` e `Profissional`), mas ainda não há endpoint/enforcement de `.xlsx` e o catálogo comercial (`apps/web/src/lib/plans-catalog.ts`) ainda marca `Exportação Excel (.xlsx)` como `comingSoon: true` (`"Em breve"`) com `highlights: []` no `<PlanUpgradeGate />`.
- As 5 páginas possuem descrições hardcoded mencionando apenas `"em CSV"`.
- O hook `useExport` converte todos os campos para `string` e `apps/web/src/lib/api.ts` ainda não expõe `api.postFile` (somente `api.getFile`).
- A biblioteca **`exceljs` (`^4.4.0`) já está instalada** em `apps/api/package.json`, mas `apps/api/src/main.ts` usa o limite padrão do Express (`100 KB`), insuficiente para payloads JSON maiores de exportação, e `ValidationPipe` usa `whitelist: true` + `forbidNonWhitelisted: true`.
- Em `apps/web/src/app/(dashboard)/membros/exportacao/page.tsx`, o mapa `STATUS_LABEL` tem `ARQUIVADO` (inexistente no enum `StatusMembro`) e omite `VISITANTE` e `TRANSFERIDO`, além de usar `new Date(m.dataNascimento)` sujeito a recuo de fuso horário em vez de `getCivilDateKey`.
- Em `apps/web/src/app/(dashboard)/financeiro/exportacao/page.tsx`, a `FT-021` removeu `receiptUrl` (LGPD) e consolidou **15 campos reais** (incluindo `source`, `payerName` e `receipt`).
- Em `apps/web/src/lib/csv.ts`, ainda não há sanitização contra *CSV Formula Injection* (`=`, `+`, `-`, `@`, `\t`, `\r`).

---

## 2. Decisões de Arquitetura Definidas

### 2.1. Geração Server-Side em Streaming com `exceljs`, Gate `FT-025` e Payload Posicional
- **Onde gerar o `.xlsx`:** No backend (`apps/api`), reutilizando `exceljs` já instalado — **zero impacto no bundle client-side do Next.js** e geração via **`ExcelJS.stream.xlsx.WorkbookWriter`** escrevendo em stream direto para a resposta HTTP (sem arquivos temporários em disco e reduzindo drasticamente o pico de heap no Render Free 512 MB).
- **Endpoint Compartilhado (`POST /api/export/xlsx`):**
  - Centralizado no `ExportModule` (`apps/api/src/common/export/`), composto por `XlsxExportService` + `ExportController` + `ExportXlsxDto`.
  - Protegido por `JwtAuthGuard`, `@Roles(Role.ADMIN, Role.STAFF, Role.BASIC)` (cobrindo também `BASIC` tesoureiro com acesso a `/financeiro/exportacao`), `@UseGuards(UserThrottlerGuard)` + `@Throttle`, e **`planEnforcement.assertFeatureEnabled(user.tenantId!, 'exportXlsx')`** (`403 PLAN_FEATURE_RESTRICTED` para tenants `GRATUITO`).
  - **Limite de body isolado na rota:** configurar `express.json({ limit: '5mb' })` exclusivamente para `/api/export/xlsx` (preservando o limite global de `100kb` nas rotas públicas como `/api/leads` e `/api/public/signup`).
  - **Payload em matriz posicional (`rows: (string | number | boolean | null)[][]`)** alinhada por índice a `columns: ExportColumnDto[]`: reduz o tamanho do JSON em ~50% e valida estritamente com `whitelist: true` e `forbidNonWhitelisted: true`.
  - Limites validados via `class-validator`:
    - Máximo de colunas: `30`;
    - Máximo de linhas: `5.000`;
    - Comprimento máximo por célula textual (ex.: `2.000` chars);
    - Nome da aba sanitizado (máx. 31 chars, removendo `\ / ? * [ ] :`);
    - Nome de arquivo sanitizado (`Content-Disposition: attachment; filename="<prefix>-YYYY-MM-DD.xlsx"`).
  - Content-Type oficial: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.

### 2.2. Contrato Tipado de Campos (`ExportField`, Datas sem Desvio de Fuso e Anti-Formula Injection)
Evoluir `ExportField` e `useExport` para suportar tipagem semântica mantendo retrocompatibilidade total com o formato CSV:

```ts
export type ExportFormat = 'csv' | 'xlsx';
export type ExportFieldType = 'text' | 'number' | 'currency' | 'date' | 'datetime' | 'phone';

export interface ExportField {
  key: string;
  label: string;
  type?: ExportFieldType; // default: 'text'
}
```

- **No formato `csv`:** continua usando a formatação textual legível em `pt-BR` via `downloadCsv`, com proteção contra *CSV Formula Injection* (escapando strings iniciadas por `=`, `+`, `-`, `@`, `\t`, `\r`).
- **No formato `xlsx`:** envia valores tipados ao `POST /api/export/xlsx`, com normalização civil no frontend para eliminar qualquer desvio de fuso horário:
  - `currency`: número decimal puro positivo (ex.: `150.5`) com `numFmt: '"R$ "#,##0.00'` e alinhamento à direita (permite `=SOMA(...)` e gráficos imediatos no Excel);
  - `number`: número puro (ex.: `17`, `2026`) com `numFmt: '#,##0'` e alinhamento à direita;
  - `date`: string civil `YYYY-MM-DD` (normalizada via `getCivilDateKey` / data local) convertida no servidor para `new Date(Date.UTC(y, m - 1, d))` com `numFmt: 'dd/mm/yyyy'` (sem deslocamento de fuso);
  - `datetime`: string civil local `YYYY-MM-DDTHH:mm` convertida no servidor para `new Date(Date.UTC(y, m - 1, d, h, min))` com `numFmt: 'dd/mm/yyyy hh:mm'` (usada em `dataInicio` e `dataFim` da Agenda);
  - `phone`: texto explícito (`numFmt: '@'`, valor `string`) preservando `+55...` e zeros à esquerda **sem** inserir apóstrofo literal visível na célula;
  - `text`: escrito estritamente como literal `string` no ExcelJS (nunca `{ formula }`), com proteção contra *Formula Injection* para strings iniciadas por `=`/`@` sem corromper `phone` nem números.

---

## 3. Experiência de Usuário (UX / ODS e Governança de Planos)

### 3.1. Evolução do `ExportShell` (`apps/web/src/components/app/export-shell.tsx`)
- **Comportamento por plano (`planCapabilities.exportXlsx`):**
  - **Planos `Essencial` e `Profissional` (`exportXlsx === true`):** ambos os radio buttons (**`Excel (.xlsx)`** e **`CSV`**) habilitados, **iniciando selecionado em `Excel (.xlsx)` por padrão**;
  - **Plano `Gratuito` (`exportXlsx === false`):** inicia selecionado em **`CSV`**:
    - Para **`ADMIN`**: exibe `Excel (.xlsx)` com ícone de cadeado / badge `Essencial` abrindo `<PlanUpgradeGate variant="modal" feature="exportXlsx" />` ao clicar;
    - Para **`STAFF` / `BASIC`**: oculta a opção `Excel (.xlsx)`, mantendo somente `CSV` limpo e sem atrito.
- Novas props controladas no `ExportShell`:
  - `format: ExportFormat`;
  - `onFormatChange: (format: ExportFormat) => void`;
  - `exporting?: boolean` (desabilita o botão durante a geração assíncrona, evitando duplo clique e exibindo spinner + `"Gerando Excel..."`).
- Rótulo dinâmico do botão principal:
  - `format === 'csv'` → `"Exportar CSV"`
  - `format === 'xlsx'` → `"Exportar Excel (.xlsx)"` (ou `"Gerando Excel..."` quando `exporting`)
- Atualizar `apps/web/src/lib/plans-catalog.ts` removendo `comingSoon: true` / `"Em breve"` de `Exportação Excel (.xlsx)` na Landing Page e preenchendo os `highlights` de `PLAN_FEATURE_GATE_COPY.exportXlsx`.

### 3.2. Padrão Visual da Planilha `.xlsx` Gerada (`XlsxExportService`)
- **Cabeçalho (Linha 1):** congelado (`views: [{ state: 'frozen', ySplit: 1 }]`), com **AutoFilter** ativo (`A1:<ultimaColuna>1`), altura `26pt`, fundo escuro sóbrio (`#18181B` Obsidiana) com texto branco em negrito (`Calibri 11pt`) — constantes de estilo reutilizadas entre células para economia de memória.
- **Linhas de Dados:** efeito zebra suave em linhas alternadas (`#F8FAFC`), bordas sutis `#E2E8F0`, altura `20pt` e `wrapText` para campos longos (`descricao`, `observacoes`, `description`).
- **Auto-ajuste de Largura:** largura calculada dinamicamente pelo maior conteúdo entre cabeçalho e linhas (piso `12`, teto `48`).
- **Metadados do Workbook:** `creator = 'One Elo'`, `created = new Date()`, aba nomeada conforme o módulo (`Membros`, `Ministérios`, `Escalas`, `Agenda`, `Financeiro`).

---

## 4. Mapeamento Detalhado dos 5 Módulos

| Módulo | Rota | Nome da Aba / Prefixo | Campos e Tipos Previstos no Excel | Observações Específicas |
|---|---|---|---|---|
| **Membros** | `/membros/exportacao` | `Membros` / `membros` | `nome` (`text`), `email` (`text`), `whatsapp` (`phone`), `status` (`text`), `dataNascimento` (`date`), `createdAt` (`date`), `tags` (`text`) | Corrigir `STATUS_LABEL` para `ATIVO`, `INATIVO`, `VISITANTE`, `TRANSFERIDO` (removendo `ARQUIVADO`) e usar `getCivilDateKey` em `dataNascimento`. |
| **Ministérios** | `/ministerios/exportacao` | `Ministérios` / `ministerios` | `nome` (`text`), `descricao` (`text`), `ativo` (`text`), `membros` (`number`), `funcoes` (`number`), `createdAt` (`date`) | Contadores numéricos nativos (`membros`, `funcoes`). |
| **Escalas** | `/escalas/exportacao` | `Escalas` / `escalas` | `ministerio` (`text`), `mes` (`text`), `ano` (`number`), `status` (`text`), `dias` (`number`), `observacoes` (`text`), `createdAt` (`date`) | `ano` e `dias` como números inteiros. |
| **Agenda** | `/agenda/exportacao` | `Agenda` / `agenda` | `titulo` (`text`), `dataInicio` (`datetime`), `dataFim` (`datetime`), `local` (`text`), `status` (`text`), `descricao` (`text`), `createdAt` (`date`) | `dataInicio` e `dataFim` com **data e hora** (`dd/mm/yyyy hh:mm` no Excel e `dd/MM/yyyy HH:mm` no CSV), normalizados no fuso local sem salto de dia. |
| **Financeiro** | `/financeiro/exportacao` | `Financeiro` / `financeiro` | `date` (`date`), `paidAt` (`date`), `type` (`text`), `status` (`text`), `source` (`text`), `installment` (`text`), `description` (`text`), `account` (`text`), `category` (`text`), `evento` (`text`), `amount` (`currency`), `paymentMethod` (`text`), `counterpartyName` (`text`), `payerName` (`text`), `receipt` (`text`) | Espelha os **15 campos reais pós-`FT-021`** (sem `receiptUrl` por LGPD); `amount` positivo em moeda `R$ #,##0.00` junto com coluna `Tipo` (`Entrada`/`Saída`). |

*(Em todas as 5 páginas, atualizar a descrição de `"em CSV"` para `"em CSV ou Excel (.xlsx)"`.)*

---

## 5. Segurança, Testes e Documentação ODS

- **Segurança:**
  - `POST /api/export/xlsx` exige `JwtAuthGuard`, `planEnforcement.assertFeatureEnabled('exportXlsx')`, `@Throttle` por usuário, limite de body `5mb` isolado na rota, matriz posicional tipada (`<= 5.000` linhas, `<= 30` colunas), streaming sem arquivos em disco e proteção contra *Formula Injection* em CSV e XLSX.
- **Testes Automatizados Previstos:**
  - Backend (`xlsx-export.service.spec.ts` e `export.controller.spec.ts`): reler stream/buffer via `ExcelJS` validando aba, freeze pane, autofilter, tipos reais (`Date`, `datetime`, `number`, `currency` com `numFmt`, `phone` string preservando `+55`), sanitização, limites e bloqueio `403 PLAN_FEATURE_RESTRICTED` no `GRATUITO`.
  - Frontend (`csv.spec.ts`, `export-formatters.spec.ts`, `plans-catalog.spec.ts` via `node:test` + `npx tsx --test`), `tsc --noEmit`, `lint` e builds de produção (`apps/api` e `apps/web`).
- **Atualização de Documentação Obrigatória ao Concluir:**
  - `ai-core/skills/oneelo-design-system/EXPORT_STANDARD.md` (atualizar padrão oficial para `CSV` + `Excel (.xlsx)` com integração de planos `FT-025`).
  - `ai-context/backlog/exportacao-excel-xlsx.md`, `ai-context/backlog/README.md`, `ai-context/plans/exportacao-excel-xlsx-plan.md` e `ai-context/plans/README.md`.

---

## 6. Critérios de Aceite

- [ ] Em planos `Essencial`/`Profissional`, o `ExportShell` inicia em **Excel (`.xlsx`)** e permite alternar livremente para **CSV** em todas as 5 telas de exportação; no plano `Gratuito`, inicia em **CSV** (com cadeado/`<PlanUpgradeGate />` para `ADMIN` e `XLSX` oculto para `STAFF`/`BASIC`).
- [ ] A seleção dinâmica de campos (`selectedFields`) funciona identicamente tanto para CSV quanto para XLSX.
- [ ] A planilha `.xlsx` gerada em streaming abre sem alertas no Excel, Google Sheets e LibreOffice, com linha 1 congelada, auto-filtro, larguras ajustadas e tipos nativos (`currency`, `number`, `date`, `datetime`, `phone`, `text`).
- [ ] No Financeiro, os 15 campos reais pós-`FT-021` (sem `receiptUrl`) são exportados com `Valor` positivo formatado em moeda (`R$ #,##0.00`); na Agenda, `dataInicio`/`dataFim` incluem data e hora (`dd/mm/yyyy hh:mm`) sem desvio de fuso; em Membros, `STATUS_LABEL` cobre `VISITANTE` e `TRANSFERIDO` e telefones preservam `+55...` sem apóstrofo visível.
- [ ] Exportação CSV existente continua funcionando sem regressões e com proteção contra *Formula Injection*.
- [ ] Badge `"Em breve"` de `Exportação Excel (.xlsx)` removido de `plans-catalog.ts` (Landing Page) e `EXPORT_STANDARD.md` atualizado.

---

## Referências Relacionadas

- **Plano de desenvolvimento oficial:** [exportacao-excel-xlsx-plan.md](../plans/exportacao-excel-xlsx-plan.md)
- **Governança de Planos (`exportXlsx`):** [governanca-planos-precos.md](governanca-planos-precos.md) (`FT-025`)
- **Padrão ODS de Exportação:** `ai-core/skills/oneelo-design-system/EXPORT_STANDARD.md`
