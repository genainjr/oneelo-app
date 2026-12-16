import { Injectable, Logger } from '@nestjs/common';
import { AcaoAuditoria, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type AuditCategory =
  | 'AUTH'
  | 'MEMBERS'
  | 'MINISTRIES'
  | 'SCHEDULES'
  | 'BILLING'
  | 'SECURITY'
  | 'ADMIN';

export interface RecordAuditLogInput {
  tenantId?: string | null;
  userId?: string | null;
  entidade: string;
  entidadeId: string;
  acao: AcaoAuditoria;
  category: AuditCategory;
  description: string;
  actorName?: string | null;
  actorEmail?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown> | null;
}

const SENSITIVE_KEY_PATTERN =
  /password|senha|token|secret|authorization|cookie|hash/i;

function sanitizeMetadata(
  value: unknown,
  depth = 0,
): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined || depth > 5) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 50)
      .map((item) => sanitizeMetadata(item, depth + 1) ?? null);
  }
  if (typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) continue;
      if (v === undefined) continue;
      if (v === null) {
        out[k] = null as unknown as Prisma.InputJsonValue;
        continue;
      }
      if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean'
      ) {
        out[k] = v;
      } else {
        const nested = sanitizeMetadata(v, depth + 1);
        if (nested !== undefined) out[k] = nested;
      }
    }
    return out;
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  return undefined;
}

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Grava um registro de auditoria de forma não-bloqueante.
   * Nunca lança exceção para não interromper o fluxo principal.
   */
  async record(input: RecordAuditLogInput): Promise<void> {
    try {
      const metadata = input.metadata
        ? sanitizeMetadata(input.metadata)
        : undefined;

      await this.prisma.auditLog.create({
        data: {
          tenantId: input.tenantId ?? null,
          userId: input.userId ?? null,
          entidade: input.entidade,
          entidadeId: input.entidadeId,
          acao: input.acao,
          category: input.category,
          description: input.description,
          actorName: input.actorName ?? null,
          actorEmail: input.actorEmail ?? null,
          ipAddress: input.ipAddress ?? null,
          ...(metadata !== undefined ? { metadata } : {}),
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Falha não-bloqueante ao gravar AuditLog (${input.category}/${input.entidade}): ${message}`,
      );
    }
  }
}
