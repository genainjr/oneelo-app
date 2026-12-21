import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AcaoAuditoria,
  FinanceRole,
  FinancialTransactionSource,
  FinancialTransactionStatus,
  FinancialTransactionType,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import {
  computeImportHash,
  normalizeMemo,
  parseBankStatement,
  type ParsedStatementRow,
} from './bank-statement-parser';
import {
  ConfirmBankStatementImportDto,
  PreviewBankStatementDto,
} from './dto/bank-statement-import.dto';
import { FinanceAuthorizationService } from './finance-authorization.service';

@Injectable()
export class BankStatementImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly financeAuth: FinanceAuthorizationService,
  ) {}

  private async ensureAccess(tenantId: string, user: JwtPayload) {
    const summary = await this.financeAuth.getPermissionSummary(tenantId, user);
    if (!summary.canAccess) {
      throw new ForbiddenException('Sem permissão para acessar o módulo financeiro.');
    }
    return summary;
  }

  async previewImport(
    tenantId: string,
    user: JwtPayload,
    fileBuffer: Buffer,
    fileName: string,
    dto: PreviewBankStatementDto,
  ) {
    await this.ensureAccess(tenantId, user);

    const account = await this.prisma.financialAccount.findFirst({
      where: { id: dto.accountId, tenantId },
      select: { id: true, name: true },
    });
    if (!account) {
      throw new NotFoundException('Conta financeira não encontrada.');
    }

    const parsed = await parseBankStatement(fileBuffer, fileName, {
      dateColumn: dto.dateColumn,
      descriptionColumn: dto.descriptionColumn,
      amountColumn: dto.amountColumn,
      creditColumn: dto.creditColumn,
      debitColumn: dto.debitColumn,
    });

    if (parsed.rows.length === 0) {
      throw new BadRequestException(
        'Nenhuma movimentação válida encontrada no arquivo. Verifique o formato ou o mapeamento de colunas.',
      );
    }

    const rowsWithHash = parsed.rows.map((row) => ({
      ...row,
      importHash: computeImportHash(
        tenantId,
        dto.accountId,
        row.date,
        row.amount,
        row.type,
        row.description,
      ),
    }));

    const externalIds = rowsWithHash
      .map((r) => r.externalTransactionId)
      .filter((id): id is string => Boolean(id));
    const hashes = rowsWithHash.map((r) => r.importHash);

    const [existingTxs, pendingTxs, recentCategorized] = await Promise.all([
      this.prisma.financialTransaction.findMany({
        where: {
          tenantId,
          accountId: dto.accountId,
          cancelledAt: null,
          OR: [
            ...(externalIds.length > 0
              ? [{ externalTransactionId: { in: externalIds } }]
              : []),
            { importHash: { in: hashes } },
          ],
        },
        select: {
          id: true,
          externalTransactionId: true,
          importHash: true,
          date: true,
          amount: true,
          description: true,
        },
      }),
      this.prisma.financialTransaction.findMany({
        where: {
          tenantId,
          accountId: dto.accountId,
          status: FinancialTransactionStatus.PENDING,
          cancelledAt: null,
        },
        select: {
          id: true,
          type: true,
          amount: true,
          date: true,
          description: true,
          categoryId: true,
          memberId: true,
          category: { select: { id: true, name: true } },
        },
      }),
      this.prisma.financialTransaction.findMany({
        where: {
          tenantId,
          cancelledAt: null,
          description: { not: null },
        },
        orderBy: { date: 'desc' },
        take: 200,
        select: {
          type: true,
          description: true,
          categoryId: true,
        },
      }),
    ]);

    const existingByExternalId = new Set(
      existingTxs.map((t) => t.externalTransactionId).filter(Boolean),
    );
    const existingByHash = new Set(
      existingTxs.map((t) => t.importHash).filter(Boolean),
    );

    const duplicates: Array<ParsedStatementRow & { importHash: string; reason: string }> = [];
    const suggestedMatches: Array<{
      statementRow: ParsedStatementRow & { importHash: string };
      pendingTransaction: {
        id: string;
        description: string | null;
        date: string;
        amount: number;
        categoryName: string | null;
      };
    }> = [];
    const newTransactions: Array<
      ParsedStatementRow & { importHash: string; suggestedCategoryId: string | null }
    > = [];

    const usedPendingIds = new Set<string>();

    for (const row of rowsWithHash) {
      if (
        (row.externalTransactionId && existingByExternalId.has(row.externalTransactionId)) ||
        existingByHash.has(row.importHash)
      ) {
        duplicates.push({
          ...row,
          reason: row.externalTransactionId ? 'FITID já importado' : 'Movimentação duplicada',
        });
        continue;
      }

      const rowDateMs = new Date(`${row.date}T12:00:00Z`).getTime();
      const match = pendingTxs.find((p) => {
        if (usedPendingIds.has(p.id)) return false;
        if (p.type !== row.type) return false;
        if (Math.abs(Number(p.amount) - row.amount) > 0.01) return false;
        const diffDays = Math.abs(p.date.getTime() - rowDateMs) / (1000 * 60 * 60 * 24);
        return diffDays <= 3.5;
      });

      if (match) {
        usedPendingIds.add(match.id);
        suggestedMatches.push({
          statementRow: row,
          pendingTransaction: {
            id: match.id,
            description: match.description,
            date: match.date.toISOString().slice(0, 10),
            amount: Number(match.amount),
            categoryName: match.category?.name ?? null,
          },
        });
        continue;
      }

      const suggestedCategoryId = this.suggestCategoryId(
        row.description,
        row.type,
        recentCategorized,
      );

      newTransactions.push({
        ...row,
        suggestedCategoryId,
      });
    }

    return {
      fileName,
      fileFormat: parsed.format,
      accountId: dto.accountId,
      accountName: account.name,
      detectedColumns: parsed.detectedColumns,
      summary: {
        totalRows: rowsWithHash.length,
        duplicatesCount: duplicates.length,
        suggestedMatchesCount: suggestedMatches.length,
        newTransactionsCount: newTransactions.length,
      },
      duplicates,
      suggestedMatches,
      newTransactions,
    };
  }

  private suggestCategoryId(
    description: string,
    type: 'INCOME' | 'EXPENSE',
    history: Array<{ type: FinancialTransactionType; description: string | null; categoryId: string }>,
  ): string | null {
    const tokens = normalizeMemo(description)
      .split(' ')
      .filter((t) => t.length >= 3);
    if (tokens.length === 0) return null;

    let bestCategoryId: string | null = null;
    let bestScore = 0;

    for (const item of history) {
      if (item.type !== type || !item.description) continue;
      const histNorm = normalizeMemo(item.description);
      const score = tokens.reduce((acc, tok) => (histNorm.includes(tok) ? acc + 1 : acc), 0);
      if (score > bestScore) {
        bestScore = score;
        bestCategoryId = item.categoryId;
      }
    }

    return bestScore > 0 ? bestCategoryId : null;
  }

  async confirmImport(
    tenantId: string,
    user: JwtPayload,
    dto: ConfirmBankStatementImportDto,
  ) {
    const summary = await this.ensureAccess(tenantId, user);

    const canConfirmAndReconcile =
      summary.role === FinanceRole.FINANCE_MANAGER ||
      summary.role === FinanceRole.FINANCE_APPROVER ||
      summary.canBootstrap;

    if (!canConfirmAndReconcile && dto.reconcileMatches.length > 0) {
      throw new ForbiddenException(
        'Apenas aprovadores ou gestores financeiros podem dar baixa em lançamentos pendentes.',
      );
    }

    const account = await this.prisma.financialAccount.findFirst({
      where: { id: dto.accountId, tenantId },
      select: { id: true },
    });
    if (!account) {
      throw new NotFoundException('Conta financeira não encontrada.');
    }

    const targetStatus = canConfirmAndReconcile
      ? FinancialTransactionStatus.CONFIRMED
      : FinancialTransactionStatus.PENDING;

    return this.prisma.$transaction(async (tx) => {
      const importRecord = await tx.bankStatementImport.create({
        data: {
          tenantId,
          accountId: dto.accountId,
          importedByUserId: user.sub,
          fileName: dto.fileName,
          fileFormat: dto.fileFormat,
          totalRows: dto.totalRows,
          createdCount: dto.createTransactions.length,
          reconciledCount: dto.reconcileMatches.length,
          ignoredCount: dto.ignoredCount,
        },
      });

      for (const match of dto.reconcileMatches) {
        await tx.financialTransaction.updateMany({
          where: {
            id: match.transactionId,
            tenantId,
            accountId: dto.accountId,
            status: FinancialTransactionStatus.PENDING,
          },
          data: {
            status: FinancialTransactionStatus.CONFIRMED,
            paidAt: new Date(`${match.date}T12:00:00Z`),
            externalTransactionId: match.externalTransactionId ?? undefined,
            importHash: match.importHash,
            statementImportId: importRecord.id,
          },
        });
      }

      for (const item of dto.createTransactions) {
        const txDate = new Date(`${item.date}T12:00:00Z`);
        await tx.financialTransaction.create({
          data: {
            tenantId,
            accountId: dto.accountId,
            categoryId: item.categoryId,
            memberId: item.memberId ?? null,
            createdByUserId: user.sub,
            type: item.type as FinancialTransactionType,
            status: targetStatus,
            source: FinancialTransactionSource.TREASURY,
            date: txDate,
            paidAt: canConfirmAndReconcile ? txDate : null,
            amount: item.amount,
            description: item.description,
            externalTransactionId: item.externalTransactionId ?? null,
            importHash: item.importHash,
            statementImportId: importRecord.id,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: user.sub,
          entidade: 'bank_statement_imports',
          entidadeId: importRecord.id,
          acao: AcaoAuditoria.CREATE,
          payloadAfter: {
            fileName: dto.fileName,
            fileFormat: dto.fileFormat,
            accountId: dto.accountId,
            createdCount: dto.createTransactions.length,
            reconciledCount: dto.reconcileMatches.length,
            ignoredCount: dto.ignoredCount,
          } as any,
        },
      });

      return importRecord;
    });
  }
}
