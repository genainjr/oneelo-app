# Plano - Exportação para Excel (.xlsx) além de CSV (FT-024)

Status geral: concluido  
Data de criação: 2026-12-01  
Branch sugerida para implementação: feature/exportacao-excel-xlsx  

## Planos e Referências Relacionados

- [Template Oficial de Planos](PLAN_TEMPLATE.md)
- [Backlog FT-024: Exportação para Excel (`.xlsx`) além de CSV](../backlog/exportacao-excel-xlsx.md)
- [Backlog FT-025: Governança de Planos e Preços (`exportXlsx`)](../backlog/governanca-planos-precos.md)
- [Backlog FT-021: Dízimos e Ofertas Digitais (campos reais do Financeiro)](../backlog/dizimos-ofertas-pix-comprovantes.md)
- [Padrão de Exportação ODS](../../ai-core/skills/oneelo-design-system/EXPORT_STANDARD.md)
- [OneElo Design System (ODS)](../../ai-core/skills/oneelo-design-system/README.md)

---

## 1. Objetivo da Entrega

Habilitar a exportação oficial em **Excel (`.xlsx`)** em todas as 5 telas de exportação tabular do One Elo (`/membros/exportacao`, `/ministerios/exportacao`, `/escalas/exportacao`, `/agenda/exportacao` e `/financeiro/exportacao`), respeitando integralmente a governança de planos (`FT-025`), o sigilo LGPD do Financeiro (`FT-021`) e as restrições de memória do Render Free:

1. **Geração server-side em streaming (`POST /api/export/xlsx`):** reutilizar `exceljs` (`^4.4.0`) já instalado em `apps/api` com `WorkbookWriter` em streaming (baixo consumo de heap, zero arquivo em disco e zero aumento no bundle do Next.js), validado por DTO posicional, `@Throttle`, limite de body `5mb` isolado na rota e enforcement da capacidade `exportXlsx`.
2. **Tipagem nativa real no Excel sem desvio de fuso:** exportar moeda (`R$ #,##0.00` positiva junto com `Tipo` no Financeiro), inteiros (`#,##0`), datas civis (`dd/mm/yyyy`), data e hora na Agenda (`dd/mm/yyyy hh:mm`), telefones como texto (`@` preservando `+55...` sem apóstrofo visível) e textos livres protegidos contra *Formula Injection* (tanto em CSV quanto em XLSX).
3. **Experiência ODS e Planos no `ExportShell`:** iniciar selecionado em **Excel (`.xlsx`)** para planos `Essencial`/`Profissional` (`exportXlsx: true`) com alternância em 1 clique para **CSV**; no plano `Gratuito` (`exportXlsx: false`), iniciar em **CSV** exibindo cadeado + `<PlanUpgradeGate variant="modal" feature="exportXlsx" />` para `ADMIN` e ocultando `XLSX` para `STAFF`/`BASIC`.
4. **Atualização comercial e documental:** remover o badge `"Em breve"` de `Exportação Excel (.xlsx)` na Landing Page (`plans-catalog.ts`), enriquecer os `highlights` do `<PlanUpgradeGate />`, corrigir `STATUS_LABEL` em `/membros/exportacao` (`VISITANTE` e `TRANSFERIDO`), espelhar os 15 campos reais pós-`FT-021` em `/financeiro/exportacao` e atualizar `EXPORT_STANDARD.md`.

---

## 2. Contexto e Diagnóstico

A auditoria do código atual revelou 6 pontos técnicos essenciais para uma implementação livre de regressões:

1. **Governança de planos já ativa (`FT-025`):** `apps/api/src/common/utils/tenant-plan.ts` já define `exportXlsx: false` no `GRATUITO` e `true` no `BASICO` (*Essencial*) e `PROFISSIONAL`. Além disso, `apps/web/src/lib/plans-catalog.ts` ainda marca `Exportação Excel (.xlsx)` como `comingSoon: true` (linhas 174 e 299–306) e deixa `PLAN_FEATURE_GATE_COPY.exportXlsx.highlights` vazio (linhas 505–510).
2. **Limite padrão de payload JSON (`100 KB`) + `forbidNonWhitelisted` (`apps/api/src/main.ts`):** sem configuração de limite de body na rota `/api/export/xlsx`, payloads de 500 a 5.000 linhas falhariam com `413 Payload Too Large`. Adotar payload em matriz posicional (`rows: CellValue[][]`) reduz o JSON em ~50% e satisfaz `whitelist: true` + `forbidNonWhitelisted: true` via `@ValidatorConstraint` customizado (sem `@Type` para não sofrer coerção indevida de `enableImplicitConversion: true`), enquanto `NestFactory.create(AppModule, { bodyParser: false })` permite montar `express.json({ limit: '5mb' })` **antes** do fallback global `100kb`, preservando a proteção nas demais rotas.
3. **Orçamento de memória no Render Free (512 MB):** usar `ExcelJS.stream.xlsx.WorkbookWriter` com constantes de estilo reutilizadas evita picos de >150 MB de heap ao gerar planilhas próximas do teto de 5.000 linhas × 30 colunas.
4. **Contrato real do Financeiro pós-`FT-021` (`apps/web/src/app/(dashboard)/financeiro/exportacao/page.tsx`):** a tela hoje possui **15 campos** (`date`, `paidAt`, `type`, `status`, `source`, `installment`, `description`, `account`, `category`, `evento`, `amount`, `paymentMethod`, `counterpartyName`, `payerName`, `receipt`) — `receiptUrl` foi removido por LGPD e não deve voltar.
5. **Fuso horário e Formula Injection:**
   - Em `membros/exportacao/page.tsx`, `new Date(m.dataNascimento)` pode recuar 1 dia dependendo do fuso (deve usar `getCivilDateKey`); na Agenda (`agenda/exportacao/page.tsx`), `dataInicio`/`dataFim` possuem horário local e precisam ser normalizados como string civil local `YYYY-MM-DDTHH:mm` antes de enviar ao backend para evitar salto de dia após 21h (BRT).
   - No `downloadCsv` (`apps/web/src/lib/csv.ts`), falta sanitização contra *CSV Formula Injection* (`=`, `+`, `-`, `@`, `\t`, `\r`). No `ExcelJS`, gravar valores `string` diretamente já produz células literais (não fórmulas `<f>`), evitando corromper telefones `+55...` com apóstrofo literal visível.
6. **Cliente HTTP frontend (`apps/web/src/lib/api.ts`):** hoje expõe apenas `api.getFile`; falta adicionar `api.postFile(path, body, options)` reutilizando `requestFile` para download do blob `.xlsx` com preservação de `Content-Disposition` e `HttpError`.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

1. **Contrato HTTP de `POST /api/export/xlsx`:**
   - Body JSON:
     - `filenamePrefix: string` (sanitizado `^[a-z0-9-]+$`, fallback `'exportacao'`);
     - `sheetName: string` (sanitizado, removendo `\ / ? * [ ] :`, máx. 31 caracteres);
     - `columns: Array<{ key: string; label: string; type?: 'text' | 'number' | 'currency' | 'date' | 'datetime' | 'phone' }>` (1 a 30 colunas);
     - `rows: Array<Array<string | number | boolean | null>>` (1 a 5.000 linhas, cada linha com comprimento `<= columns.length` e strings truncadas/validadas até 2.000 chars).
   - Autorização e proteção:
     - `JwtAuthGuard` global + `@Roles(Role.ADMIN, Role.STAFF, Role.BASIC)` (permitindo `BASIC` com permissão financeira exportar `/financeiro/exportacao`);
     - `planEnforcement.assertFeatureEnabled(user.tenantId!, 'exportXlsx')` (`403 PLAN_FEATURE_RESTRICTED`);
     - `@UseGuards(UserThrottlerGuard)` + `@Throttle({ default: { ttl: 60_000, limit: 15 } })`;
     - Parser JSON de `5mb` acoplado exclusivamente ao path `/api/export/xlsx` (mantendo `100kb` global).
2. **Streaming e Formatação ExcelJS (`XlsxExportService`):**
   - Utilizar `ExcelJS.stream.xlsx.WorkbookWriter` escrevendo em `PassThrough` (coletando o stream antes de enviar a resposta HTTP para garantir resposta JSON limpa em eventual erro e manter baixo pico de heap no Render Free) com objetos constantes de `font`, `fill`, `border` e `alignment`.
   - Calcular larguras antes do commit das linhas (varredura leve nos valores recebidos: piso `12`, teto `48`).
   - Cabeçalho congelado (`ySplit: 1`), `autoFilter` (`A1:<col>1`), fundo `#18181B`, texto branco negrito `Calibri 11pt`, altura `26pt`; linhas com zebra `#F8FAFC`, borda `#E2E8F0`, altura `20pt`, `wrapText` em colunas longas.
   - Conversão estrita por tipo:
     - `currency`: número finito + `numFmt: '"R$ "#,##0.00'`, alinhamento à direita;
     - `number`: número finito + `numFmt: '#,##0'`, alinhamento à direita;
     - `date`: regex `^(\d{4})-(\d{2})-(\d{2})$` → `new Date(Date.UTC(y, m - 1, d))` + `numFmt: 'dd/mm/yyyy'`;
     - `datetime`: regex `^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})` → `new Date(Date.UTC(y, m - 1, d, h, min))` + `numFmt: 'dd/mm/yyyy hh:mm'`;
     - `phone`: `String(val)` + `numFmt: '@'`;
     - `text`: `String(val)` literal (sem `{ formula }`), neutralizando prefixos de fórmula perigosos (`=`, `@`) sem alterar `+55...` de `phone` nem números.
3. **Normalização no Frontend (`useExport` + `export-formatters.ts`):**
   - `ExportField` aceita `type?: ExportFieldType`.
   - `useExport` passa a gerenciar `formatOverride: ExportFormat | null` derivando `format = !canExportXlsx ? 'csv' : (formatOverride ?? 'xlsx')` (zero `useEffect` com `setState` síncrono, compatível com `react-hooks/set-state-in-effect` e sem flash visual), `setFormat`, `exporting` e `error`, suportando `rowMapper` que devolve tanto a representação `csv` legível em `pt-BR` quanto o valor tipado `xlsx` (ou um único mapper auxiliar tipado por `ExportFieldType` para eliminar duplicação nas 5 páginas!).
   - Datas civis (`dataNascimento`, `transaction.date`, `transaction.paidAt`) normalizadas via `getCivilDateKey` (`YYYY-MM-DD`); timestamps (`createdAt`, `evento.dataInicio`, `evento.dataFim`) normalizados no fuso local do navegador (`YYYY-MM-DD` para `date` e `YYYY-MM-DDTHH:mm` para `datetime`).
4. **Gate de Planos no `ExportShell` (`FT-025`):**
   - `ExportShell` lê `useAuthUser()` para derivar `canExportXlsx = Boolean(user?.tenant?.planCapabilities?.exportXlsx ?? true)` (enquanto carrega) e `isAdmin = user?.role === 'ADMIN'`.
   - No plano `GRATUITO` (`canExportXlsx === false`):
     - `format` permanece em `'csv'`;
     - Se `ADMIN`: renderiza opção `Excel (.xlsx)` com ícone `Lock` + selo `Essencial`, abrindo `<PlanUpgradeGate variant="modal" feature="exportXlsx" currentPlan={user.tenant?.plano} tenantName={user.tenant?.nome} />` ao clicar;
     - Se `STAFF`/`BASIC`: oculta a opção `Excel (.xlsx)` para manter interface limpa.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma tarefa ou etapa, atualize imediatamente seu checkbox para `[x]`, apresente o resumo das validações e **aguarde a autorização explícita do usuário antes de iniciar a etapa seguinte**.

### Etapa 0 - Preparação, Branch e Baseline
Status: concluido

- [x] Confirmar working tree limpo e sincronizado com `development`
- [x] Criar branch dedicada `feature/exportacao-excel-xlsx` a partir de `development`
- [x] Validar baseline atual (`npm.cmd test -w apps/api` e `npx -w apps/web tsc --noEmit`)
- [x] Critério de validação da etapa: Branch criada a partir de `development` e baseline compilando e passando sem erros.

### Etapa 1 - Backend de Exportação `.xlsx` em Streaming, Limite de Body e Gate de Plano (`FT-025`)
Status: concluido

- [x] Criar `apps/api/src/common/export/dto/export-xlsx.dto.ts`:
  - [x] Definir `ExportColumnType` (`'text' | 'number' | 'currency' | 'date' | 'datetime' | 'phone'`) e `ExportColumnDto` (`key`, `label`, `type?`)
  - [x] Definir `ExportXlsxDto` com `filenamePrefix`, `sheetName`, `columns` (`ArrayMinSize(1)`, `ArrayMaxSize(30)`) e `rows` como matriz posicional (`ArrayMinSize(1)`, `ArrayMaxSize(5000)`, validando comprimento por linha e tamanho máximo de texto por célula de forma compatível com `whitelist: true` e `forbidNonWhitelisted: true`)
- [x] Criar `apps/api/src/common/export/xlsx-export.service.ts`:
  - [x] Implementar geração em streaming via `ExcelJS.stream.xlsx.WorkbookWriter` escrevendo em `PassThrough` (sem arquivos em disco e reutilizando constantes de estilo para baixo consumo de memória no Render Free)
  - [x] Implementar sanitização de `sheetName` (máx. 31 chars, removendo `\ / ? * [ ] :`) e `filenamePrefix` (`<prefix>-YYYY-MM-DD.xlsx`)
  - [x] Implementar cálculo de larguras dinâmicas por coluna (piso `12`, teto `48`), cabeçalho congelado (`#18181B`, negrito branco `Calibri 11pt`, altura `26pt`), `AutoFilter`, zebra `#F8FAFC`, bordas `#E2E8F0` e `wrapText` em colunas longas
  - [x] Implementar conversão tipada nativa para `currency` (`"R$ "#,##0.00`), `number` (`#,##0`), `date` (`YYYY-MM-DD` → `Date.UTC` + `dd/mm/yyyy`), `datetime` (`YYYY-MM-DDTHH:mm` → `Date.UTC` + `dd/mm/yyyy hh:mm`), `phone` (`@` preservando `+55...` sem apóstrofo visível) e `text` (string literal segura contra *Formula Injection*)
- [x] Criar `apps/api/src/common/export/export.controller.ts`:
  - [x] Expor `POST /api/export/xlsx` com `@Roles(Role.ADMIN, Role.STAFF, Role.BASIC)`, `@UseGuards(UserThrottlerGuard)` + `@Throttle`, e validação `planEnforcement.assertFeatureEnabled(user.tenantId!, 'exportXlsx')`
  - [x] Responder com `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` e `Content-Disposition: attachment; filename="..."` em stream
- [x] Atualizar `apps/api/src/common/export/export.module.ts` registrando `ExportController` e `XlsxExportService`
- [x] Atualizar `apps/api/src/main.ts` configurando `NestFactory.create(AppModule, { bodyParser: false })` com `express.json({ limit: '5mb' })` exclusivamente para `/api/export/xlsx` antes do fallback global `100kb` (`json` + `urlencoded`)
- [x] Criar testes unitários em `apps/api/src/common/export/xlsx-export.service.spec.ts` e `apps/api/src/common/export/export.controller.spec.ts`:
  - [x] Validar releitura do `.xlsx` gerado via `ExcelJS` (nome da aba sanitizado, freeze pane, `autoFilter`, larguras entre 12 e 48, `currency`, `number`, `date`, `datetime`, `phone` com `+55` íntegro e proteção anti-formula injection)
  - [x] Validar bloqueio `403 PLAN_FEATURE_RESTRICTED` para `GRATUITO`, liberação para `BASICO`/`PROFISSIONAL` (inclusive `Role.BASIC`) e validação de limites de linhas/colunas
- [x] Critério de validação da etapa: `npx jest xlsx-export.service.spec.ts export.controller.spec.ts` e `npm.cmd run build -w apps/api` passando com código 0.

### Etapa 2 - Infraestrutura Frontend (`api.postFile`, Sanitização CSV, `useExport`, `ExportShell` e Catálogo Comercial)
Status: concluido

- [x] Atualizar `apps/web/src/lib/api.ts`:
  - [x] Adicionar `api.postFile(path, body, options)` reutilizando `requestFile` com `method: 'POST'`
- [x] Atualizar `apps/web/src/lib/csv.ts`:
  - [x] Adicionar sanitização contra *CSV Formula Injection* para valores textuais iniciados por `=`, `+`, `-`, `@`, `\t`, `\r` (mantendo BOM UTF-8 e escape de aspas `""`)
- [x] Criar `apps/web/src/lib/export-formatters.ts`:
  - [x] Implementar helpers puros de normalização civil (`toExportDateValue` usando `getCivilDateKey` para datas civis e data local `YYYY-MM-DD` para timestamps; `toExportDateTimeValue` gerando `YYYY-MM-DDTHH:mm` no fuso local; formatação textual `pt-BR` correspondente para CSV)
- [x] Criar testes unitários em `apps/web/src/lib/csv.spec.ts` e `apps/web/src/lib/export-formatters.spec.ts` usando `node:test` + `node:assert/strict`
- [x] Evoluir `apps/web/src/hooks/use-export.ts`:
  - [x] Suportar `ExportFormat` (`'csv' | 'xlsx'`), `ExportFieldType`, `sheetName`, `canExportXlsx` (padrão `'xlsx'` quando liberado; forçado em `'csv'` quando bloqueado), estado `exporting`, e resolução de valores distintos para CSV (`string`) e XLSX (`string | number | boolean | null`)
  - [x] Integrar chamada assíncrona `api.postFile('/api/export/xlsx', ...)` com download automático do blob usando o `fileName` de `Content-Disposition` (com fallback seguro) e tratamento amigável de erros (`HttpError` / `isPlanRestrictionError`)
- [x] Evoluir `apps/web/src/components/app/export-shell.tsx`:
  - [x] Habilitar seletor controlado entre **`Excel (.xlsx)`** e **`CSV`** (removendo `(em breve)` e `disabled`)
  - [x] Integrar `useAuthUser()` + `planCapabilities.exportXlsx`: no `GRATUITO`, manter `CSV` selecionado, mostrar opção `Excel (.xlsx)` com ícone `Lock`/badge `Essencial` abrindo `<PlanUpgradeGate variant="modal" feature="exportXlsx" />` para `ADMIN` e ocultar `XLSX` para `STAFF`/`BASIC`
  - [x] Atualizar botão principal com rótulo dinâmico (`Exportar Excel (.xlsx)` / `Exportar CSV` / `Gerando Excel...` com spinner `Loader2`) e `disabled={loading || exporting || selectedFields.length === 0 || totalItems === 0}`
- [x] Atualizar `apps/web/src/lib/plans-catalog.ts` e `apps/web/src/lib/plans-catalog.spec.ts`:
  - [x] Remover `comingSoon: true` / `"Em breve"` de `Exportação Excel (.xlsx)` nos highlights do plano `Essencial` (separando de `Grupos/Kids`) e na matriz comparativa `PLAN_COMPARISON_SECTIONS`
  - [x] Preencher `PLAN_FEATURE_GATE_COPY.exportXlsx` com `description` rica e `highlights` claros para o `<PlanUpgradeGate />`
- [x] Critério de validação da etapa: `npx tsx --test apps/web/src/lib/csv.spec.ts apps/web/src/lib/export-formatters.spec.ts apps/web/src/lib/plans-catalog.spec.ts` e `npx -w apps/web tsc --noEmit` passando sem erros.

### Etapa 3 - Atualização Granular das 5 Telas de Exportação
Status: concluido

- [x] Atualizar `apps/web/src/app/(dashboard)/membros/exportacao/page.tsx`:
  - [x] Tipar `ALL_FIELDS` (`whatsapp: 'phone'`, `dataNascimento: 'date'`, `createdAt: 'date'`)
  - [x] Corrigir `STATUS_LABEL` incluindo `ATIVO`, `INATIVO`, `VISITANTE` e `TRANSFERIDO` (removendo `ARQUIVADO`)
  - [x] Corrigir `dataNascimento` via `toExportDateValue` (`getCivilDateKey`, eliminando desvio de fuso horário), configurar `sheetName: 'Membros'`, conectar `format`/`onFormatChange`/`exporting` no `ExportShell` e atualizar descrição para `"em CSV ou Excel (.xlsx)"`
- [x] Atualizar `apps/web/src/app/(dashboard)/ministerios/exportacao/page.tsx`:
  - [x] Tipar `ALL_FIELDS` (`membros: 'number'`, `funcoes: 'number'`, `createdAt: 'date'`), configurar `sheetName: 'Ministérios'`, conectar `format`/`onFormatChange`/`exporting` e atualizar descrição
- [x] Atualizar `apps/web/src/app/(dashboard)/escalas/exportacao/page.tsx`:
  - [x] Tipar `ALL_FIELDS` (`ano: 'number'`, `dias: 'number'`, `createdAt: 'date'`), configurar `sheetName: 'Escalas'`, conectar `format`/`onFormatChange`/`exporting` e atualizar descrição
- [x] Atualizar `apps/web/src/app/(dashboard)/agenda/exportacao/page.tsx`:
  - [x] Tipar `ALL_FIELDS` (`dataInicio: 'datetime'`, `dataFim: 'datetime'`, `createdAt: 'date'`) exportando data e hora (`dd/mm/yyyy hh:mm` no Excel e `dd/MM/yyyy HH:mm` no CSV) sem deslocamento de fuso
  - [x] Configurar `sheetName: 'Agenda'`, conectar `format`/`onFormatChange`/`exporting` e atualizar descrição
- [x] Atualizar `apps/web/src/app/(dashboard)/financeiro/exportacao/page.tsx`:
  - [x] Tipar os **15 campos reais pós-`FT-021`** (`date: 'date'`, `paidAt: 'date'`, `type`, `status`, `source`, `installment`, `description`, `account`, `category`, `evento`, `amount: 'currency'` positivo junto com `Tipo`, `paymentMethod`, `counterpartyName`, `payerName`, `receipt` — mantendo `receiptUrl` ausente por LGPD)
  - [x] Configurar `sheetName: 'Financeiro'`, conectar `format`/`onFormatChange`/`exporting` e atualizar descrição
- [x] Critério de validação da etapa: `npx -w apps/web tsc --noEmit`, `npm.cmd run lint -w apps/web` e `npm.cmd run build -w apps/web` passando sem erros.

### Etapa 4 - Validação Integrada, Documentação ODS e Fechamento
Status: concluido

- [x] Executar bateria completa de testes backend (`npm.cmd test -w apps/api`) e frontend (`npx tsx --test apps/web/src/lib/csv.spec.ts apps/web/src/lib/export-formatters.spec.ts apps/web/src/lib/plans-catalog.spec.ts apps/web/src/lib/sidebar-navigation.spec.ts apps/web/src/lib/brand-theme.spec.ts apps/web/src/lib/auth-redirect.spec.ts`)
- [x] Executar builds de produção (`npm.cmd run build -w apps/api` e `npm.cmd run build -w apps/web`)
- [x] Validar ponta a ponta em desktop e mobile (`390×844`):
  - [x] Planos `Essencial` e `Profissional`: `ExportShell` inicia em `Excel (.xlsx)` nas 5 telas, baixa `.xlsx` e `.csv` conforme campos selecionados, inclusive para `BASIC` com `FinancePermission` em `/financeiro/exportacao`
  - [x] Conferência dos arquivos `.xlsx` gerados: linha 1 congelada, AutoFilter ativo, larguras legíveis, soma nativa `=SOMA(...)` em `Valor` (`R$ #,##0.00`), `dataInicio`/`dataFim` na Agenda com data e hora (`dd/mm/yyyy hh:mm`) corretas, `dataNascimento` sem desvio de 1 dia e `whatsapp` (`+55...`) intacto sem apóstrofo visível
  - [x] Plano `Gratuito`: `ExportShell` inicia em `CSV`; para `ADMIN`, clique em `Excel (.xlsx)` abre `<PlanUpgradeGate variant="modal" feature="exportXlsx" />`; para `STAFF`/`BASIC`, opção `XLSX` fica oculta; chamada direta a `POST /api/export/xlsx` retorna `403 PLAN_FEATURE_RESTRICTED`
  - [x] Landing Page (`/`): confirmar remoção do badge `"Em breve"` em `Exportação Excel (.xlsx)` na vitrine de planos e matriz comparativa
- [x] Atualizar `ai-core/skills/oneelo-design-system/EXPORT_STANDARD.md` documentando o suporte oficial a `CSV` e `Excel (.xlsx)`, `ExportFieldType`, `api.postFile` e o gate por plano `exportXlsx`
- [x] Atualizar `ai-context/backlog/exportacao-excel-xlsx.md` marcando status concluído
- [x] Atualizar `ai-context/backlog/README.md` marcando `FT-024` como implementado
- [x] Atualizar `ai-context/plans/exportacao-excel-xlsx-plan.md` marcando todos os checkboxes `[x]` e `Status geral: concluido`
- [x] Atualizar `ai-context/plans/README.md` refletindo a conclusão da `FT-024`
- [x] Critério de validação da etapa: Testes e builds verdes em `apps/api` e `apps/web`, planilhas validadas em todos os 5 módulos e documentação ODS/contexto sincronizada.

---

## 5. Critérios de Aceite Gerais

- [x] Em planos `Essencial` e `Profissional`, todas as 5 telas de exportação iniciam em **Excel (`.xlsx`)** com alternância livre para **CSV**, respeitando dinamicamente `selectedFields`.
- [x] No plano `Gratuito`, o endpoint `POST /api/export/xlsx` bloqueia com `403 PLAN_FEATURE_RESTRICTED`, o `ExportShell` inicia em `CSV`, exibe cadeado + `<PlanUpgradeGate variant="modal" feature="exportXlsx" />` para `ADMIN` e oculta `XLSX` para `STAFF`/`BASIC`.
- [x] A geração `.xlsx` roda 100% em streaming no backend (`ExcelJS.stream.xlsx.WorkbookWriter`) sem escrita em disco, com limite de body `5mb` isolado na rota `/api/export/xlsx`, payload em matriz posicional, rate limit por usuário e zero aumento de bundle em `apps/web`.
- [x] As planilhas geradas possuem cabeçalho congelado (`#18181B`), AutoFilter, zebra, auto-largura e tipos nativos corretos: moeda (`R$ #,##0.00` positiva no Financeiro junto com os 15 campos reais pós-`FT-021`, sem `receiptUrl`), números inteiros, datas civis (`dd/mm/yyyy` sem desvio de fuso), data e hora na Agenda (`dd/mm/yyyy hh:mm`) e telefones como texto (`@`) preservando `+55...` sem apóstrofo visível.
- [x] A exportação CSV continua funcionando sem regressões e passa a sanitizar valores contra *CSV Formula Injection*, e `/membros/exportacao` exibe corretamente os status `VISITANTE` e `TRANSFERIDO`.
- [x] O catálogo comercial (`plans-catalog.ts`) não exibe mais `"Em breve"` em `Exportação Excel (.xlsx)` e o padrão ODS (`EXPORT_STANDARD.md`) está atualizado.
