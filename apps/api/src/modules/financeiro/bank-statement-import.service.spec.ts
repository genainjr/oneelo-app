import { ForbiddenException } from '@nestjs/common';
import { FinanceRole, FinancialTransactionStatus, FinancialTransactionType, Role } from '@prisma/client';
import { BankStatementImportService } from './bank-statement-import.service';
import { computeImportHash } from './bank-statement-parser';

describe('BankStatementImportService', () => {
  const user = {
    sub: 'user-1',
    tenantId: 'tenant-1',
    role: Role.ADMIN,
  } as any;

  it('classifies duplicates, suggested matches, and new transactions in previewImport', async () => {
    const dupHash = computeImportHash('tenant-1', 'acc-1', '2026-04-10', 100, 'INCOME', 'PIX DIZIMO');
    const prismaMock = {
      financialAccount: {
        findFirst: jest.fn().mockResolvedValue({ id: 'acc-1', name: 'Conta Principal' }),
      },
      financialTransaction: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'tx-dup', externalTransactionId: null, importHash: dupHash }])
          .mockResolvedValueOnce([
            {
              id: 'tx-pend',
              type: FinancialTransactionType.EXPENSE,
              amount: 200,
              date: new Date('2026-04-12T12:00:00Z'),
              description: 'Conta de Energia',
              categoryId: 'cat-luz',
              memberId: null,
              category: { id: 'cat-luz', name: 'Energia' },
            },
          ])
          .mockResolvedValueOnce([
            {
              type: FinancialTransactionType.EXPENSE,
              description: 'Tarifa Bancaria Mensal',
              categoryId: 'cat-tarifa',
            },
          ]),
      },
    } as any;

    const financeAuthMock = {
      getPermissionSummary: jest.fn().mockResolvedValue({
        role: FinanceRole.FINANCE_MANAGER,
        canAccess: true,
        canBootstrap: false,
      }),
    } as any;

    const service = new BankStatementImportService(prismaMock, financeAuthMock);
    const csv = [
      'Data;Descrição;Valor',
      '10/04/2026;PIX DIZIMO;100,00',
      '11/04/2026;CPFL ENERGIA;-200,00',
      '13/04/2026;TARIFA BANCARIA;-35,00',
    ].join('\n');

    const result = await service.previewImport(
      'tenant-1',
      user,
      Buffer.from(csv, 'utf8'),
      'extrato.csv',
      { accountId: 'acc-1' },
    );

    expect(result.summary).toEqual({
      totalRows: 3,
      duplicatesCount: 1,
      suggestedMatchesCount: 1,
      newTransactionsCount: 1,
    });
    expect(result.suggestedMatches[0].pendingTransaction.id).toBe('tx-pend');
    expect(result.newTransactions[0].suggestedCategoryId).toBe('cat-tarifa');
  });

  it('blocks FINANCE_OPERATOR from reconciling pending transactions', async () => {
    const prismaMock = {} as any;
    const financeAuthMock = {
      getPermissionSummary: jest.fn().mockResolvedValue({
        role: FinanceRole.FINANCE_OPERATOR,
        canAccess: true,
        canBootstrap: false,
      }),
    } as any;

    const service = new BankStatementImportService(prismaMock, financeAuthMock);
    await expect(
      service.confirmImport('tenant-1', user, {
        accountId: 'acc-1',
        fileName: 'extrato.csv',
        fileFormat: 'CSV',
        totalRows: 1,
        ignoredCount: 0,
        reconcileMatches: [
          { transactionId: 'tx-1', date: '2026-04-11', importHash: 'hash-1' },
        ],
        createTransactions: [],
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
