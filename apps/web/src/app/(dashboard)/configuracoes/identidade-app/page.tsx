"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { TenantPwaSettings } from "@/components/app/tenant-pwa-settings";
import { TenantThemeSettings } from "@/components/app/tenant-theme-settings";
import { useAuthUser } from "@/contexts/auth-user-context";
import { saveCachedTenantPwa } from "@/lib/pwa-branding";
import type { AuthUser } from "@/types";

export default function IdentidadeAppPage() {
  const router = useRouter();
  const { user: currentUser, setUser: setShellUser } = useAuthUser();

  function updateTenantLogoState(
    tenant: Partial<NonNullable<AuthUser["tenant"]>>,
  ) {
    setShellUser((current) => {
      if (!current) return current;
      const nextTenant = { ...current.tenant!, ...tenant };
      saveCachedTenantPwa(nextTenant);
      return { ...current, tenant: nextTenant };
    });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Identidade & App"
        description="Personalize as cores, identidade visual e o aplicativo (PWA) da sua comunidade"
      />

      {currentUser?.tenant ? (
        <>
          <TenantThemeSettings
            tenant={currentUser.tenant}
            onUpdated={updateTenantLogoState}
          />
          <TenantPwaSettings
            tenant={currentUser.tenant}
            onUpdated={updateTenantLogoState}
          />
        </>
      ) : null}
    </div>
  );
}
