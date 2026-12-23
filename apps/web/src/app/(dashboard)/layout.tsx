import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { DashboardShell } from '@/components/app/dashboard-shell';
import { buildTenantPwaHeadMetadata } from '@/lib/pwa-branding';
import { resolveServerTenantBrand } from '@/lib/server-tenant-brand';

export const viewport: Viewport = {
  themeColor: '#09090b',
};

export async function generateMetadata(): Promise<Metadata> {
  const headersList = await headers();
  if (headersList.get('x-oneelo-custom-domain')) {
    return {};
  }

  const tenant = await resolveServerTenantBrand();
  const { isCustomPwa, manifest, appTitle, iconUrl, appleIconUrl } =
    buildTenantPwaHeadMetadata(tenant);

  if (!isCustomPwa) {
    return {
      applicationName: appTitle,
      manifest,
      appleWebApp: {
        capable: true,
        title: appTitle,
        statusBarStyle: 'default',
      },
    };
  }

  return {
    applicationName: appTitle,
    manifest,
    appleWebApp: {
      capable: true,
      title: appTitle,
      statusBarStyle: 'default',
    },
    icons: {
      shortcut: iconUrl,
      icon: [{ url: iconUrl, type: 'image/png' }],
      apple: [{ url: appleIconUrl, sizes: '180x180', type: 'image/png' }],
    },
  };
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialTenantBrand = await resolveServerTenantBrand();

  return (
    <DashboardShell initialUser={null} initialTenantBrand={initialTenantBrand}>
      {children}
    </DashboardShell>
  );
}
