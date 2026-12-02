import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { SESSION_FILE } from './global-setup';

export default async function globalTeardown() {
  if (!fs.existsSync(SESSION_FILE)) return;

  let session: { tenantId?: string } | null = null;
  try {
    session = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
  } finally {
    fs.unlinkSync(SESSION_FILE);
  }

  if (!session?.tenantId) return;
  const tenantId = session.tenantId;
  const dbUrl = (process.env.DATABASE_URL_TEST || process.env.DATABASE_URL || '').trim();
  if (!dbUrl) return;

  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  await prisma.$connect();

  try {
    await prisma.documentJob.deleteMany({ where: { tenantId } });
    await prisma.notificationRecipient.deleteMany({ where: { notification: { tenantId } } });
    await prisma.notification.deleteMany({ where: { tenantId } });
    await prisma.auditLog.deleteMany({ where: { tenantId } });

    await prisma.escalaItem.deleteMany({ where: { escalaDia: { escala: { tenantId } } } });
    await prisma.escalaDia.deleteMany({ where: { escala: { tenantId } } });
    await prisma.escala.deleteMany({ where: { tenantId } });

    await prisma.eventoMinisterio.deleteMany({ where: { evento: { tenantId } } });
    await prisma.evento.deleteMany({ where: { tenantId } });

    await prisma.compatibilidadeFuncao.deleteMany({ where: { tenantId } });
    const minIds = (
      await prisma.ministerio.findMany({ where: { tenantId }, select: { id: true } })
    ).map((m) => m.id);
    if (minIds.length > 0) {
      await prisma.ministerioMembroFuncao.deleteMany({ where: { ministerioId: { in: minIds } } });
    }
    await prisma.ministerioMembro.deleteMany({ where: { ministerio: { tenantId } } });
    await prisma.ministerioFuncao.deleteMany({ where: { ministerio: { tenantId } } });
    await prisma.ministerio.deleteMany({ where: { tenantId } });

    await prisma.membroTag.deleteMany({ where: { membro: { tenantId } } });
    await prisma.tag.deleteMany({ where: { tenantId } });
    await prisma.solicitacaoCadastroMembro.deleteMany({ where: { tenantId } });

    await prisma.financialTransaction.deleteMany({ where: { tenantId } });
    await prisma.financialCategory.deleteMany({ where: { tenantId } });
    await prisma.financialAccount.deleteMany({ where: { tenantId } });
    await prisma.tenantPixConfig.deleteMany({ where: { tenantId } });
    await prisma.financePermission.deleteMany({ where: { tenantId } });

    await prisma.user.deleteMany({ where: { tenantId } });
    await prisma.membro.deleteMany({ where: { tenantId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
  } finally {
    await prisma.$disconnect();
  }
}
