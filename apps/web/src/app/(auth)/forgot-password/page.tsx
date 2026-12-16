import { getPublicTenantInfoServer } from '@/components/public-site/join/tenant-public';
import { isReservedSlug, normalizeSlug } from '@/lib/reserved-slugs';
import { ForgotPasswordClient } from './forgot-password-client';

interface ForgotPasswordPageProps {
  searchParams: Promise<{
    igreja?: string | string[];
    church?: string | string[];
  }>;
}

function resolveRequestedSlug(raw?: string | string[]): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const cleanSlug = normalizeSlug(value);
  if (!cleanSlug || isReservedSlug(cleanSlug)) return null;
  return cleanSlug;
}

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const params = await searchParams;
  const churchSlug = resolveRequestedSlug(params.igreja ?? params.church);
  const initialChurch = churchSlug
    ? await getPublicTenantInfoServer(churchSlug)
    : null;

  return (
    <ForgotPasswordClient
      initialChurch={initialChurch}
      churchSlug={churchSlug}
    />
  );
}
