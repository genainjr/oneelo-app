# AI Context Bootstrap

This repository uses a centralized AI context structure.

Load and prioritize context from:

1. ./ai-core/
   Shared engineering standards, workflows, commands and skills.

2. ./ai-context/
   Repository-specific architecture, domain rules and operational context.

Rules:

- Repository-specific context overrides shared context when conflicts occur.
- Do not duplicate context inside AGENTS.md.
- Treat ai-core as the global source of truth.
- Always start from `./ai-context/index.md` and read only the specific files/skills relevant to the task (never scan or read `./ai-core/` or `./ai-context/` in full).
- Never read full files over 300 lines; search by symbol first and read only the needed line range.
- Never run commands with verbose output without filtering/limiting (use `| Select-Object -Last 30` in PowerShell or quiet/minimal flags).
- When explaining code edits, show only the changed snippet/diff; never rewrite entire files in chat.
- Do not run full test suites or automation scripts automatically unless explicitly requested or required by the current stage Gate; prefer targeted tests for the changed module.
- In the `ROADMAP & BACKLOG` conversation, never search or read code under `apps/`; use only the domain map in `./ai-context/index.md` and dispatch to an isolated conversation (see `ai-context/workflows/WORKFLOW.md`, section 4.C).
- Follow repository conventions before introducing new patterns.
- Before any implementation, confirm the work is starting from `development`, update it if needed, and create a descriptive feature branch. Do not edit code before that check.
- When creating or updating development plans in ./ai-context/plans/, strictly follow the official schema in ./ai-context/plans/PLAN_TEMPLATE.md, mandating the "## Etapas de Desenvolvimento" section with numbered sequential stages (Etapa 0, Etapa 1...), verifiable checkboxes (`- [ ]`) on ALL items, sub-items (`  - [ ]`), stage validation criteria (`- [ ] Critério de validação da etapa:`), and general acceptance criteria (never plain `- ` bullets inside stages, and never condensing multiple files/screens into a single checkbox).
