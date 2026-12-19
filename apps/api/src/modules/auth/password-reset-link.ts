const DEFAULT_LOCAL_FRONTEND_URL = 'http://localhost:3001';
const DEFAULT_PRODUCTION_FRONTEND_URL = 'https://oneelo.com.br';

export type PasswordResetLinkTenant = {
  slug?: string | null;
  customDomain?: string | null;
  customDomainVerifiedAt?: Date | null;
};

export function buildTenantAccessLink(
  path: string,
  configuredOrigins?: string,
  nodeEnv?: string,
  tenant?: PasswordResetLinkTenant | null,
) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const customDomain = tenant?.customDomain?.trim();
  if (customDomain && tenant?.customDomainVerifiedAt) {
    const normalizedDomain = customDomain
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
    return `https://${normalizedDomain}${normalizedPath}`;
  }

  const configuredFrontendUrl = configuredOrigins
    ?.split(',')
    .map((origin) => origin.trim())
    .find(Boolean);
  const frontendUrl = (
    configuredFrontendUrl ||
    (nodeEnv === 'production'
      ? DEFAULT_PRODUCTION_FRONTEND_URL
      : DEFAULT_LOCAL_FRONTEND_URL)
  ).replace(/\/$/, '');

  const slug = tenant?.slug?.trim();
  if (slug) {
    return `${frontendUrl}${normalizedPath}?igreja=${encodeURIComponent(slug)}`;
  }

  return `${frontendUrl}${normalizedPath}`;
}

export function buildPasswordResetLink(
  token: string,
  configuredOrigins?: string,
  nodeEnv?: string,
  tenant?: PasswordResetLinkTenant | null,
) {
  return buildTenantAccessLink(
    `/reset-password/${token}`,
    configuredOrigins,
    nodeEnv,
    tenant,
  );
}
