const PRODUCTION_HOST_PATTERNS = [
  /supabase\.co/i,
  /supabase\.com/i,
  /pooler\.supabase\.com/i,
  /neon\.tech/i,
  /render\.com/i,
  /rds\.amazonaws\.com/i,
];

function isLocalDatabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === 'postgres';
  } catch {
    return false;
  }
}

export function resolveSafeE2eDatabaseUrl(): string {
  const testUrl = process.env.DATABASE_URL_TEST?.trim();
  const devUrl = process.env.DATABASE_URL?.trim();

  if (testUrl) {
    if (
      PRODUCTION_HOST_PATTERNS.some((pattern) => pattern.test(testUrl)) &&
      process.env.E2E_ALLOW_REMOTE_TEST_DB !== 'true'
    ) {
      throw new Error(
        '[e2e-db-safety] DATABASE_URL_TEST aponta para host remoto protegido. Aborting.',
      );
    }
    process.env.DATABASE_URL = testUrl;
    return testUrl;
  }

  if (!devUrl) {
    throw new Error(
      '[e2e-db-safety] Defina DATABASE_URL_TEST (recomendado) ou DATABASE_URL local para executar E2E.',
    );
  }

  if (PRODUCTION_HOST_PATTERNS.some((pattern) => pattern.test(devUrl))) {
    throw new Error(
      '[e2e-db-safety] BLOQUEADO: DATABASE_URL aponta para banco remoto/produção. Use DATABASE_URL_TEST.',
    );
  }

  if (!isLocalDatabaseUrl(devUrl) && process.env.E2E_ALLOW_DEV_DB !== 'true') {
    throw new Error(
      '[e2e-db-safety] DATABASE_URL não é local. Defina E2E_ALLOW_DEV_DB=true ou DATABASE_URL_TEST.',
    );
  }

  return devUrl;
}
