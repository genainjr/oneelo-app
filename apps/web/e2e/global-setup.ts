import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { PrismaClient, Plano, Role, StatusMembro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const PRODUCTION_HOST_PATTERNS = [
  /supabase\.co/i,
  /supabase\.com/i,
  /pooler\.supabase\.com/i,
  /neon\.tech/i,
  /render\.com/i,
  /rds\.amazonaws\.com/i,
];

function loadApiEnvIfNeeded() {
  const envPath = path.resolve(__dirname, '../../../apps/api/.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function resolveSafeDbUrl(): string {
  loadApiEnvIfNeeded();
  const url = (process.env.DATABASE_URL_TEST || process.env.DATABASE_URL || '').trim();
  if (!url) {
    throw new Error('[playwright globalSetup] DATABASE_URL_TEST ou DATABASE_URL ausente.');
  }
  if (
    PRODUCTION_HOST_PATTERNS.some((p) => p.test(url)) &&
    process.env.E2E_ALLOW_REMOTE_TEST_DB !== 'true'
  ) {
    throw new Error('[playwright globalSetup] BLOQUEADO: URL aponta para banco remoto protegido.');
  }
  process.env.DATABASE_URL = url;
  return url;
}

export const SESSION_FILE = path.resolve(__dirname, '.e2e-session.json');

export default async function globalSetup() {
  const dbUrl = resolveSafeDbUrl();
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  await prisma.$connect();

  try {
    const uid = randomUUID().slice(0, 8);
    const slug = `e2e-pw-${uid}`;
    const password = 'E2ePassword@123';
    const senhaHash = await bcrypt.hash(password, 6);

    const tenant = await prisma.tenant.create({
      data: {
        nome: `Igreja Playwright ${uid}`,
        slug,
        plano: Plano.PROFISSIONAL,
        ativo: true,
      },
    });

    const createAccount = async (role: Role, label: string) => {
      const email = `${slug}-${label}@test.local`;
      const membro = await prisma.membro.create({
        data: {
          tenantId: tenant.id,
          nome: `${label.toUpperCase()} PW ${uid}`,
          email,
          status: StatusMembro.ATIVO,
        },
      });
      const user = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          memberId: membro.id,
          nome: `${label.toUpperCase()} PW ${uid}`,
          email,
          senhaHash,
          role,
          ativo: true,
          onboardingCompletedAt: new Date(),
        },
      });
      return { userId: user.id, memberId: membro.id, email, password, role };
    };

    const [admin, staff, basic] = await Promise.all([
      createAccount(Role.ADMIN, 'admin'),
      createAccount(Role.STAFF, 'staff'),
      createAccount(Role.BASIC, 'basic'),
    ]);

    fs.writeFileSync(
      SESSION_FILE,
      JSON.stringify({ tenantId: tenant.id, slug, admin, staff, basic }, null, 2),
      'utf8',
    );
  } finally {
    await prisma.$disconnect();
  }
}
