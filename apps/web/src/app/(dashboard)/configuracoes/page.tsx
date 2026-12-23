"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Skeleton } from "@/components/app/skeleton";
import { DataTable, Column, SortState } from "@/components/app/data-table";
import { FilterActions, FilterShell } from "@/components/app/filter-shell";
import { FilterInput, FilterSelect } from "@/components/app/filter-field";
import { useFilterState } from "@/hooks/use-filter-state";
import { StatusBadge } from "@/components/app/status-badge";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { UsuarioModal } from "@/components/app/usuario-modal";
import { PlanUpgradeGate } from "@/components/app/plan-upgrade-gate";
import { ImageUploadPanel } from "@/components/app/image-upload-panel";
import { saveCachedTenantPwa } from "@/lib/pwa-branding";
import { formatActivationExpiration, buildActivationWelcomeMessage } from "@/lib/activation-message";
import { LiturgiaEscalasSettings } from "@/components/app/liturgia-escalas-settings";
import { formatDocumentMask } from "@/lib/billing";
import { useAuthUser } from "@/contexts/auth-user-context";
import { api, buildQuery } from "@/lib/api";
import { getPlanLabel, isPlanRestrictionError } from "@/lib/plans-catalog";
import {
  buildImageFormData,
  IMAGE_UPLOAD_ACCEPT,
  validateImageFile,
} from "@/lib/image-upload";
import {
  User,
  AuditLog,
  AuthUser,
  PaginatedItemsResponse,
  FinanceRole,
  Plano,
} from "@/types";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { includesNormalizedText } from "@/lib/utils";

type TenantLogoPayload = NonNullable<AuthUser["tenant"]>;

type UserFilterState = {
  search: string;
  role: "" | User["role"];
  status: "" | User["status"];
};

const EMPTY_USER_FILTERS: UserFilterState = {
  search: "",
  role: "",
  status: "",
};



export default function ConfiguracoesPage() {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { formatDateTime } = useDateFormatter();
  const { user: currentUser, setUser: setShellUser } = useAuthUser();
  const [activeTab, setActiveTab] = useState<"igreja" | "segmentos" | "usuarios" | "audit">(() => {
    const tab = searchParams.get("tab");
    if (tab === "segmentos" || tab === "usuarios" || tab === "audit" || tab === "igreja") {
      return tab;
    }
    return "igreja";
  });

  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [usersLoading, setUsersLoading] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [managerLimitGate, setManagerLimitGate] = useState<{
    currentCount?: number;
    maxCount?: number;
    requiredPlan?: Plano;
  } | null>(null);
  const [createdActivationLink, setCreatedActivationLink] = useState<
    string | null
  >(null);
  const [createdActivationUser, setCreatedActivationUser] =
    useState<User | null>(null);
  const [activationLinksByUser, setActivationLinksByUser] = useState<
    Record<string, string>
  >({});
  const [activationLinkLoadingId, setActivationLinkLoadingId] = useState<
    string | null
  >(null);

  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [logoLoading, setLogoLoading] = useState(false);
  const [logoRemoving, setLogoRemoving] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [logoSuccess, setLogoSuccess] = useState("");
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [churchNome, setChurchNome] = useState("");
  const [churchDocumentType, setChurchDocumentType] = useState<"CNPJ" | "CPF">("CNPJ");
  const [churchDocument, setChurchDocument] = useState("");
  const [churchAddress, setChurchAddress] = useState("");
  const [churchEmail, setChurchEmail] = useState("");
  const [churchPhone, setChurchPhone] = useState("");
  const [churchPresidenteNome, setChurchPresidenteNome] = useState("");
  const [churchLegalRepName, setChurchLegalRepName] = useState("");
  const [churchLegalRepCpf, setChurchLegalRepCpf] = useState("");
  const [churchSaving, setChurchSaving] = useState(false);
  const [churchError, setChurchError] = useState("");
  const [churchSuccess, setChurchSuccess] = useState("");
  const [churchInitialSnapshot, setChurchInitialSnapshot] = useState({
    nome: "",
    presidenteNome: "",
    email: "",
    phone: "",
    document: "",
    address: "",
    legalRepName: "",
    legalRepCpf: "",
  });
  const auditLogsTopRef = useRef<HTMLElement | null>(null);

  const [userPage, setUserPage] = useState(1);
  const [userFilters, setUserFilters] = useState<UserFilterState>(EMPTY_USER_FILTERS);
  const {
    formState: userFilterState,
    setField: setUserFilterField,
    handleClear: handleClearUserFilters,
    handleSubmit: handleUserFilterSubmit,
    isDebouncing: isUserDebouncing,
  } = useFilterState<UserFilterState>({
    initialState: EMPTY_USER_FILTERS,
    debounceFields: [],
    debounceMs: 350,
    onApply: (filters) => {
      setUserFilters(filters);
      setUserPage(1);
    },
  });

  const [auditPage, setAuditPage] = useState(1);
  const {
    formState: auditFilterState,
    setField: setAuditFilterField,
    handleClear: handleClearAuditFilters,
    handleSubmit: handleAuditFilterSubmit,
  } = useFilterState({
    initialState: {
      acao: "",
      entidade: "",
      operador: "",
    },
    onApply: () => {
      setAuditPage(1);
    },
  });
  const [userSort, setUserSort] = useState<SortState>({
    key: "nome",
    direction: "asc",
  });
  const itemsPerPage = 10;

  const filteredUsers = useMemo(() => users.filter((user) => {
    const matchesSearch = includesNormalizedText(
      [user.nome, user.email, user.telefoneLogin, user.membro?.nome].filter(Boolean).join(" "),
      userFilters.search,
    );
    const matchesRole = !userFilters.role || user.role === userFilters.role;
    const matchesStatus = !userFilters.status || user.status === userFilters.status;
    return matchesSearch && matchesRole && matchesStatus;
  }), [userFilters, users]);

  const sortedUsers = useMemo(() => {
    const arr = [...filteredUsers];
    arr.sort((a, b) => {
      let cmp = 0;
      if (userSort.key === "createdAt") {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else {
        cmp = (a.nome || "").localeCompare(b.nome || "", "pt-BR");
      }
      return userSort.direction === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [filteredUsers, userSort]);

  const pagedUsers = useMemo(
    () =>
      sortedUsers.slice((userPage - 1) * itemsPerPage, userPage * itemsPerPage),
    [sortedUsers, userPage],
  );

  const isAdmin = currentUser?.role === "ADMIN";
  const planCaps = currentUser?.tenant?.planCapabilities;
  const canFinance = planCaps?.financeiro ?? true;
  const canCustomDomain = planCaps?.customDomain ?? true;
  const maxAdminStaffUsers = planCaps?.maxAdminStaffUsers ?? null;
  const activeManagersCount = useMemo(
    () =>
      users.filter(
        (u) =>
          (u.role === "ADMIN" || u.role === "STAFF") &&
          (u.status === "PENDING" || (u.ativo && u.status !== "DISABLED")),
      ).length,
    [users],
  );
  const handleSaveChurchProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!churchNome.trim()) {
      setChurchError("Informe o nome da igreja.");
      return;
    }
    setChurchSaving(true);
    setChurchError("");
    setChurchSuccess("");
    try {
      const updatedTenant = await api.patch<TenantLogoPayload>("/api/auth/tenant/profile", {
        nome: churchNome.trim(),
        ...(churchEmail.trim() ? { email: churchEmail.trim() } : {}),
        ...(churchPhone.trim() ? { telefone: churchPhone.trim() } : {}),
        presidenteNome: churchPresidenteNome.trim() || null,
      });
      if (churchDocument.trim()) {
        await api.put("/api/billing/profile", {
          document: churchDocument.trim(),
          legalName: churchNome.trim(),
          billingEmail: churchEmail.trim() || currentUser?.email || "contato@igreja.org",
          ...(churchPhone.trim() ? { phone: churchPhone.trim() } : {}),
          ...(churchAddress.trim() ? { address: churchAddress.trim() } : {}),
          ...(churchLegalRepName.trim()
            ? { legalRepresentativeName: churchLegalRepName.trim() }
            : {}),
          ...(churchLegalRepCpf.trim()
            ? { legalRepresentativeCpf: churchLegalRepCpf.trim() }
            : {}),
        });
      }
      if (currentUser) {
        const nextUser: AuthUser = {
          ...currentUser,
          tenant: {
            ...currentUser.tenant,
            ...updatedTenant,
          },
        };
        setShellUser(nextUser);
        saveCachedTenantPwa(nextUser.tenant);
      }
      setChurchInitialSnapshot({
        nome: churchNome.trim(),
        presidenteNome: churchPresidenteNome.trim(),
        email: churchEmail.trim(),
        phone: churchPhone.trim(),
        document: churchDocument.trim(),
        address: churchAddress.trim(),
        legalRepName: churchLegalRepName.trim(),
        legalRepCpf: churchLegalRepCpf.trim(),
      });
      setChurchSuccess("Dados da igreja atualizados com sucesso.");
    } catch (err: unknown) {
      setChurchError(
        err instanceof Error ? err.message : "Erro ao salvar dados da igreja.",
      );
    } finally {
      setChurchSaving(false);
    }
  };

  useEffect(() => {
    if (!currentUser?.tenant) return;
    const nome = currentUser.tenant.nome || "";
    const presidenteNome = currentUser.tenant.presidenteNome || "";
    const email = currentUser.tenant.email || "";
    const phone = currentUser.tenant.telefone || "";
    setChurchNome(nome);
    setChurchPresidenteNome(presidenteNome);
    setChurchEmail((prev) => prev || email);
    setChurchPhone((prev) => prev || phone);
    setChurchInitialSnapshot((prev) => ({
      ...prev,
      nome: nome.trim(),
      presidenteNome: presidenteNome.trim(),
      email: (prev.email || email).trim(),
      phone: (prev.phone || phone).trim(),
    }));
  }, [currentUser?.tenant]);

  useEffect(() => {
    if (!currentUser || !isAdmin || activeTab !== "igreja") return;
    let cancelled = false;
    api
      .get<{
        documentType?: "CNPJ" | "CPF";
        document?: string;
        address?: string | null;
        billingEmail?: string;
        phone?: string | null;
        legalRepresentativeName?: string | null;
        legalRepresentativeCpf?: string | null;
      } | null>("/api/billing/profile")
      .then((profile) => {
        if (cancelled || !profile) return;
        if (profile.documentType) setChurchDocumentType(profile.documentType);
        if (profile.document) setChurchDocument(formatDocumentMask(profile.document));
        if (profile.address) setChurchAddress(profile.address);
        if (profile.legalRepresentativeName) {
          setChurchLegalRepName(profile.legalRepresentativeName);
        }
        if (profile.legalRepresentativeCpf) {
          setChurchLegalRepCpf(formatDocumentMask(profile.legalRepresentativeCpf));
        }
        if (profile.billingEmail) {
          setChurchEmail((prev) => prev || profile.billingEmail || "");
        }
        if (profile.phone) {
          setChurchPhone((prev) => prev || profile.phone || "");
        }
        setChurchInitialSnapshot((prev) => ({
          ...prev,
          document: profile.document ? formatDocumentMask(profile.document).trim() : prev.document,
          address: (profile.address || prev.address).trim(),
          legalRepName: (profile.legalRepresentativeName || prev.legalRepName).trim(),
          legalRepCpf: profile.legalRepresentativeCpf
            ? formatDocumentMask(profile.legalRepresentativeCpf).trim()
            : prev.legalRepCpf,
          email: (prev.email || profile.billingEmail || "").trim(),
          phone: (prev.phone || profile.phone || "").trim(),
        }));
      })
      .catch(() => {
        // Perfil de faturamento opcional
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, currentUser, isAdmin]);

  const logoPreview = currentUser?.tenant?.logoUrl ?? null;
  const auditActionOptions = [
    { value: "", label: t("audit.filters.allOperations") },
    { value: "CRIAR", label: t("audit.actions.CRIAR") },
    { value: "ATUALIZAR", label: t("audit.actions.ATUALIZAR") },
    { value: "DELETAR", label: t("audit.actions.DELETAR") },
    { value: "LOGIN", label: t("audit.actions.LOGIN") },
    { value: "LOGOUT", label: t("audit.actions.LOGOUT") },
  ];
  const auditResourceOptions = [
    { value: "", label: t("audit.filters.allResources") },
    { value: "usuarios", label: t("audit.resources.usuarios") },
    { value: "User", label: t("audit.resources.User") },
    {
      value: "user_auth_provider",
      label: t("audit.resources.user_auth_provider"),
    },
    {
      value: "push_subscription",
      label: t("audit.resources.push_subscription"),
    },
    { value: "membros", label: t("audit.resources.membros") },
    { value: "ministerios", label: t("audit.resources.ministerios") },
    { value: "escalas", label: t("audit.resources.escalas") },
    { value: "Tenant", label: t("audit.resources.Tenant") },
  ];
  const auditOperatorOptions = [
    { value: "", label: t("audit.filters.allOperators") },
    { value: "platform", label: t("audit.platformOperator") },
    ...[...users]
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .map((user) => ({ value: user.id, label: user.nome })),
  ];



  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    setError(null);
    try {
      const data = await api.get<User[]>("/api/auth/users");
      setUsers(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("errorLoading"));
    } finally {
      setUsersLoading(false);
    }
  }, [isAdmin, t]);

  const loadAuditLogs = useCallback(
    async (page: number) => {
      if (!isAdmin) return;
      setAuditLoading(true);
      setError(null);
      try {
        const query = buildQuery({
          page,
          limit: itemsPerPage,
          acao: auditFilterState.acao || undefined,
          entidade: auditFilterState.entidade || undefined,
          operador: auditFilterState.operador || undefined,
        });
        const data = await api.get<
          PaginatedItemsResponse<AuditLog> | AuditLog[]
        >(`/api/auth/audit-logs${query}`);

        if (Array.isArray(data)) {
          setAuditLogs(data);
          setAuditTotal(data.length);
        } else {
          setAuditLogs(Array.isArray(data.items) ? data.items : []);
          setAuditTotal(typeof data.total === "number" ? data.total : 0);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t("errorLoading"));
      } finally {
        setAuditLoading(false);
      }
    },
    [auditFilterState.acao, auditFilterState.operador, auditFilterState.entidade, isAdmin, t],
  );

  const reloadActiveData = useCallback(() => {
    return activeTab === "usuarios" ? loadUsers() : loadAuditLogs(auditPage);
  }, [activeTab, auditPage, loadAuditLogs, loadUsers]);

  useEffect(() => {
    if (currentUser && isAdmin) {
      queueMicrotask(() => {
        void loadUsers();
      });
    }
  }, [currentUser, isAdmin, loadUsers]);

  useEffect(() => {
    if (currentUser && isAdmin) {
      queueMicrotask(() => {
        void loadAuditLogs(auditPage);
      });
    }
  }, [currentUser, isAdmin, auditPage, loadAuditLogs]);

  function openCreate() {
    setEditingUser(null);
    setCreatedActivationLink(null);
    setCreatedActivationUser(null);
    setModalOpen(true);
  }

  function openEdit(user: User) {
    setEditingUser(user);
    setCreatedActivationLink(null);
    setCreatedActivationUser(null);
    setModalOpen(true);
  }

  async function handleSave(
    data: Partial<User> & {
      senha?: string;
      financePermission?: FinanceRole | null;
    },
  ) {
    const { financePermission, ...userData } = data;
    let savedUserId = editingUser?.id;

    try {
      if (editingUser) {
        await api.patch(`/api/auth/users/${editingUser.id}`, userData);
      } else {
        const created = await api.post<User>("/api/auth/users", userData);
        savedUserId = created.id;
        setCreatedActivationLink(created.activationLink ?? null);
        setCreatedActivationUser(created.activationLink ? created : null);
        if (created.activationLink) {
          setActivationLinksByUser((current) => ({
            ...current,
            [created.id]: created.activationLink!,
          }));
        }
      }
    } catch (err) {
      if (isPlanRestrictionError(err) && isAdmin) {
        setModalOpen(false);
        setManagerLimitGate({
          currentCount: err.data.current ?? activeManagersCount,
          maxCount: err.data.max ?? maxAdminStaffUsers ?? undefined,
          requiredPlan: err.data.requiredPlan,
        });
      }
      throw err;
    }

    if (canFinance && savedUserId && financePermission !== undefined) {
      await api.patch(`/api/financeiro/permissions/users/${savedUserId}`, {
        role: financePermission,
      });
    }

    await loadUsers();
    if (auditPage === 1) {
      await loadAuditLogs(1);
    } else {
      setAuditPage(1);
    }
  }

  async function handleDelete() {
    if (!deletingUser) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/auth/users/${deletingUser.id}`);
      setDeletingUser(null);
      await loadUsers();
      if (auditPage === 1) {
        await loadAuditLogs(1);
      } else {
        setAuditPage(1);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("errorDeactivate"));
      setDeletingUser(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  function openLogoPicker() {
    logoInputRef.current?.click();
  }

  function updateTenantLogoState(tenant: TenantLogoPayload) {
    setShellUser((current) => {
      if (!current) return current;
      const nextTenant = { ...current.tenant!, ...tenant };
      saveCachedTenantPwa(nextTenant);
      return { ...current, tenant: nextTenant };
    });
    router.refresh();
  }

  async function handleLogoSelected(file: File | undefined) {
    if (!file) return;

    setLogoError("");
    setLogoSuccess("");

    const validationError = validateImageFile(file);
    if (validationError) {
      setLogoError(validationError);
      return;
    }

    setLogoLoading(true);
    try {
      const updated = await api.post<TenantLogoPayload>(
        "/api/auth/tenant/logo",
        buildImageFormData(file),
      );
      updateTenantLogoState(updated);
      setLogoSuccess("Logo atualizada com sucesso.");
    } catch (err: unknown) {
      setLogoError(err instanceof Error ? err.message : "Nao foi possivel atualizar a logo.");
    } finally {
      setLogoLoading(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
    }
  }

  async function handleRemoveLogo() {
    setLogoError("");
    setLogoSuccess("");
    setLogoRemoving(true);
    try {
      const updated = await api.delete<TenantLogoPayload>(
        "/api/auth/tenant/logo",
      );
      updateTenantLogoState(updated);
      setLogoSuccess("Logo removida com sucesso.");
    } catch (err: unknown) {
      setLogoError(err instanceof Error ? err.message : "Nao foi possivel remover a logo.");
    } finally {
      setLogoRemoving(false);
    }
  }

  function scrollAuditLogsToTop() {
    if (typeof window === "undefined") return;

    window.setTimeout(() => {
      const target = auditLogsTopRef.current;
      if (!target) return;

      const dashboardScrollContainer = target.closest<HTMLElement>(
        "[data-dashboard-scroll-container]",
      );

      if (dashboardScrollContainer) {
        const containerRect = dashboardScrollContainer.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const top =
          dashboardScrollContainer.scrollTop +
          targetRect.top -
          containerRect.top -
          16;

        dashboardScrollContainer.scrollTo({
          top: Math.max(top, 0),
          behavior: "smooth",
        });
        return;
      }

      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  }

  function handleAuditPageChange(page: number) {
    setAuditPage(page);
    scrollAuditLogsToTop();
  }

  if (!currentUser) {
    return (
      <div className="p-6 max-w-7xl mx-auto flex items-center justify-center min-h-[50vh]">
        <div className="flex space-x-4">
          <div className="flex-1 space-y-4 py-1">
            <Skeleton className="h-4 w-3/4 bg-gray-250" />
            <div className="space-y-2">
              <Skeleton className="h-4 bg-gray-250" />
              <Skeleton className="h-4 w-5/6 bg-gray-250" />
            </div>
          </div>
        </div>
    </div>
  );
}
  if (!isAdmin) {
    return (
      <div className="p-6 max-w-xl mx-auto mt-12 text-center bg-white border border-gray-150 shadow-sm rounded-2xl">
        <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg
            className="w-8 h-8"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-gray-800 mb-2">
          {t("accessRestricted.title")}
        </h2>
        <p className="text-sm text-gray-500 mb-6 leading-relaxed">
          {t("accessRestricted.description")}
        </p>
        <button
          onClick={() => (window.location.href = "/")}
          className="px-5 py-2 bg-brand hover:bg-brand-hover text-brand-foreground font-semibold text-sm rounded-xl transition-all shadow-sm"
        >
          {t("accessRestricted.backToDashboard")}
        </button>
      </div>
    );
  }

  function renderUserRoleBadge(user: User) {
    const badges: Record<string, string> = {
      ADMIN: "bg-red-50 text-red-700 border-red-100",
      STAFF: "bg-accent-soft text-accent-ink border-accent-soft-border",
      BASIC: "bg-gray-50 text-gray-600 border-gray-200",
    };

    return (
      <StatusBadge
        label={tCommon(`roles.${user.role}` as Parameters<typeof tCommon>[0]) || user.role}
        className={`rounded-lg border ${badges[user.role] || "bg-gray-50"}`}
      />
    );
  }

  function renderUserStatusBadge(user: User) {
    if (user.status === "PENDING") {
      return (
        <StatusBadge
          label={t("users.status.pending")}
          className="border bg-amber-50 text-amber-700 border-amber-100"
        />
      );
    }

    const isActive = user.status ? user.status === "ACTIVE" : user.ativo;

    return (
      <StatusBadge
        label={isActive ? t("users.status.active") : t("users.status.inactive")}
        className={`border ${isActive ? "bg-emerald-50 text-emerald-700 border-emerald-100" : "bg-gray-100 text-gray-500 border-gray-250"}`}
      />
    );
  }

  async function copyActivationInvitation(user: User, link: string) {
    const message = buildActivationWelcomeMessage(
      user,
      link,
      currentUser?.tenant?.nome,
    );

    if (!navigator.clipboard) {
      setError(
        "Nao foi possivel copiar o convite de ativacao neste navegador.",
      );
      return;
    }

    try {
      await navigator.clipboard.writeText(message);
    } catch {
      setError("Nao foi possivel copiar o convite de ativacao.");
    }
  }

  async function copyActivationLink(user: User) {
    const link = activationLinksByUser[user.id] || user.activationLink;
    if (!link) return;

    await copyActivationInvitation(user, link);
  }

  async function regenerateActivationLink(user: User) {
    setActivationLinkLoadingId(user.id);
    setError(null);

    try {
      const updated = await api.post<User>(
        `/api/auth/users/${user.id}/activation-link`,
      );
      if (updated.activationLink) {
        setActivationLinksByUser((current) => ({
          ...current,
          [user.id]: updated.activationLink!,
        }));
        setCreatedActivationLink(updated.activationLink);
        setCreatedActivationUser(updated);
      }
      await loadUsers();
      if (auditPage === 1) {
        await loadAuditLogs(1);
      } else {
        setAuditPage(1);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Nao foi possivel gerar novo link de ativacao.");
    } finally {
      setActivationLinkLoadingId(null);
    }
  }

  function getAuditActionLabel(action: string) {
    const labels: Record<string, string> = {
      CRIAR: t("audit.actions.CRIAR"),
      ATUALIZAR: t("audit.actions.ATUALIZAR"),
      DELETAR: t("audit.actions.DELETAR"),
      LOGIN: t("audit.actions.LOGIN"),
      LOGOUT: t("audit.actions.LOGOUT"),
    };

    return labels[action] ?? action;
  }

  function getAuditResourceLabel(resource: string) {
    const labels: Record<string, string> = {
      usuarios: t("audit.resources.usuarios"),
      User: t("audit.resources.User"),
      user_auth_provider: t("audit.resources.user_auth_provider"),
      push_subscription: t("audit.resources.push_subscription"),
      membros: t("audit.resources.membros"),
      ministerios: t("audit.resources.ministerios"),
      escalas: t("audit.resources.escalas"),
      Tenant: t("audit.resources.Tenant"),
    };

    return labels[resource] ?? resource;
  }

  function getAuditOperatorName(log: AuditLog) {
    if (log.user?.role === "SUPER_ADMIN") {
      return t("audit.platformOperator");
    }

    return log.user?.nome || t("audit.system");
  }

  function renderAuditOperationBadge(log: AuditLog) {
    const badges: Record<string, string> = {
      CRIAR: "bg-emerald-50 text-emerald-700 border-emerald-100",
      ATUALIZAR: "bg-blue-50 text-blue-700 border-blue-100",
      DELETAR: "bg-rose-50 text-rose-700 border-rose-100",
      LOGIN: "bg-accent-soft text-accent-ink border-accent-soft-border",
      LOGOUT: "bg-gray-100 text-gray-600 border-gray-200",
    };

    return (
      <StatusBadge
        label={getAuditActionLabel(log.acao)}
        className={`rounded-lg border font-bold ${badges[log.acao] || "bg-gray-50"}`}
      />
    );
  }

  const userColumns: Column<User>[] = [
    {
      key: "nome",
      header: t("users.columns.name"),
      className: "font-semibold text-gray-800",
      sortable: true,
    },
    {
      key: "email",
      header: t("users.columns.email"),
      hideOnMobile: true,
      render: (u) => <span className="text-gray-500">{u.email}</span>,
    },
    {
      key: "telefoneLogin" as keyof User,
      header: t("users.columns.loginPhone"),
      hideOnMobile: true,
      render: (u: User) => (
        <span className="text-gray-500">{u.telefoneLogin || "-"}</span>
      ),
    },
    {
      key: "role",
      header: t("users.columns.role"),
      render: renderUserRoleBadge,
    },
    {
      key: "membro" as keyof User,
      header: t("users.columns.member"),
      hideOnMobile: true,
      render: (u) =>
        u.membro ? (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-lg font-medium">
            <svg
              className="w-3 h-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
            {u.membro.nome}
          </span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: "ativo",
      header: t("users.columns.status"),
      render: renderUserStatusBadge,
    },
    {
      key: "createdAt",
      header: t("users.columns.registeredAt"),
      hideOnMobile: true,
      sortable: true,
      render: (u) => (
        <span className="text-xs text-gray-400">
          {formatDateTime(u.createdAt)}
        </span>
      ),
    },
    {
      key: "id",
      header: t("users.columns.actions"),
      render: (u) => (
        <div className="flex items-center gap-2">
          {u.status === "PENDING" && (
            <button
              onClick={() =>
                activationLinksByUser[u.id]
                  ? copyActivationLink(u)
                  : regenerateActivationLink(u)
              }
              disabled={activationLinkLoadingId === u.id}
              title={
                activationLinksByUser[u.id]
                  ? "Copiar convite de ativacao"
                  : "Gerar link de ativacao"
              }
              className="p-2 border border-amber-100 hover:bg-amber-50 rounded-xl text-amber-600 transition-all flex items-center justify-center disabled:opacity-60"
            >
              {activationLinkLoadingId === u.id ? (
                <svg
                  className="w-4 h-4 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
              ) : (
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13.5 6H15a3 3 0 010 6h-1.5m-3 0H9a3 3 0 010-6h1.5m-3 6h9"
                  />
                </svg>
              )}
            </button>
          )}
          <button
            onClick={() => openEdit(u)}
            title={t("users.editTooltip")}
            className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl text-blue-600 bg-white transition-all hover:bg-blue-50 flex items-center justify-center"
          >
            <svg
              className="w-4 h-4 text-blue-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
              />
            </svg>
          </button>
          {u.id !== currentUser?.id && (
            <button
              onClick={() => setDeletingUser(u)}
              title={t("users.deactivateTooltip")}
              className="p-2 border border-red-100 hover:bg-red-50 rounded-xl text-red-500 transition-all flex items-center justify-center"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </button>
          )}
        </div>
      ),
    },
  ];

  const auditColumns: Column<AuditLog>[] = [
    {
      key: "createdAt",
      header: t("audit.columns.dateTime"),
      render: (log) => (
        <span className="text-xs text-gray-500">
          {formatDateTime(log.createdAt)}
        </span>
      ),
    },
    {
      key: "user",
      header: t("audit.columns.operator"),
      render: (log) => (
        <div className="flex flex-col">
          <span className="font-semibold text-gray-800 text-xs">
            {getAuditOperatorName(log)}
          </span>
          {log.user?.email && (
            <span className="text-[10px] text-gray-400">{log.user.email}</span>
          )}
        </div>
      ),
    },
    {
      key: "acao",
      header: t("audit.columns.operation"),
      render: renderAuditOperationBadge,
    },
    {
      key: "entidade",
      header: t("audit.columns.resource"),
      hideOnMobile: true,
      render: (log) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-gray-700">
            {getAuditResourceLabel(log.entidade)}
          </span>
          {log.entidadeId && (
            <span className="text-[9px] text-gray-400 font-mono">
              ID: {log.entidadeId}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "ipAddress",
      header: t("audit.columns.ipAddress"),
      hideOnMobile: true,
      render: (log) => (
        <span className="text-[11px] text-gray-400 font-mono">
          {log.ipAddress || "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      <PageHeader title={t("pageTitle")} description={t("pageDescription")} />

      {error && (
        <div className="p-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={() => reloadActiveData()}
            className="underline font-semibold hover:text-red-800"
          >
            {t("retry")}
          </button>
        </div>
      )}

      {/* Tabs (padrão /financeiro) */}
      <div className="border-b border-gray-200">
        <div className="grid grid-cols-2 gap-2 pb-2 sm:flex sm:gap-6 sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveTab("igreja")}
            className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === "igreja"
                ? "bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink"
                : "text-gray-500 hover:text-gray-700 sm:border-transparent"
            }`}
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
              />
            </svg>
            <span>Dados da Igreja</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("segmentos")}
            className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === "segmentos"
                ? "bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink"
                : "text-gray-500 hover:text-gray-700 sm:border-transparent"
            }`}
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
            <span>Segmentos do Culto</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("usuarios");
              setUserPage(1);
            }}
            className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === "usuarios"
                ? "bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink"
                : "text-gray-500 hover:text-gray-700 sm:border-transparent"
            }`}
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
            <span>
              {t("tabs.users")} ({users.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("audit");
              setAuditPage(1);
            }}
            className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === "audit"
                ? "bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink"
                : "text-gray-500 hover:text-gray-700 sm:border-transparent"
            }`}
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span>
              {t("tabs.audit")} ({auditTotal})
            </span>
          </button>
        </div>
      </div>

      {activeTab === "igreja" && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-2xs">
            <input
              ref={logoInputRef}
              type="file"
              accept={IMAGE_UPLOAD_ACCEPT}
              className="hidden"
              onChange={(event) => handleLogoSelected(event.target.files?.[0])}
            />
            <ImageUploadPanel
              title="Logo da igreja"
              description="Imagem usada para identificar o tenant nas telas e impressoes."
              imageUrl={logoPreview}
              fallbackName={currentUser.tenant?.nome || "Igreja"}
              alt={currentUser.tenant?.nome || "Logo da igreja"}
              uploading={logoLoading}
              removing={logoRemoving}
              removeDisabled={!logoPreview}
              onUploadClick={openLogoPicker}
              onRemoveClick={handleRemoveLogo}
              className="border-0 bg-transparent p-0 shadow-none"
            />
            {logoError && (
              <p className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {logoError}
              </p>
            )}
            {logoSuccess && (
              <p className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                {logoSuccess}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900">Informações da Igreja</h3>
                <p className="text-sm text-gray-500">
                  Dados cadastrais, CNPJ/CPF, endereço e contatos da organização.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 font-mono">
                  {currentUser.tenant?.slug || "—"}
                </span>
                <span className="rounded-lg border border-accent-soft-border bg-accent-soft px-2.5 py-1 font-semibold text-accent-ink">
                  Plano {getPlanLabel(currentUser.tenant?.plano)}
                </span>
              </div>
            </div>

            <form onSubmit={handleSaveChurchProfile} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Nome da Igreja *
                  </label>
                  <input
                    type="text"
                    required
                    value={churchNome}
                    onChange={(e) => setChurchNome(e.target.value)}
                    placeholder="Ex.: Igreja Batista Central"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Tipo de Documento
                  </label>
                  <select
                    value={churchDocumentType}
                    onChange={(e) => setChurchDocumentType(e.target.value as "CNPJ" | "CPF")}
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  >
                    <option value="CNPJ">CNPJ</option>
                    <option value="CPF">CPF</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    {churchDocumentType}
                  </label>
                  <input
                    type="text"
                    value={churchDocument}
                    onChange={(e) => setChurchDocument(formatDocumentMask(e.target.value))}
                    placeholder={churchDocumentType === "CNPJ" ? "00.000.000/0001-00" : "000.000.000-00"}
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    E-mail de Contato
                  </label>
                  <input
                    type="email"
                    value={churchEmail}
                    onChange={(e) => setChurchEmail(e.target.value)}
                    placeholder="contato@igreja.org"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={churchPhone}
                    onChange={(e) => setChurchPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Endereço
                  </label>
                  <input
                    type="text"
                    value={churchAddress}
                    onChange={(e) => setChurchAddress(e.target.value)}
                    placeholder="Rua, número, bairro, cidade - UF"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Presidente da Comunidade / Igreja
                  </label>
                  <input
                    type="text"
                    value={churchPresidenteNome}
                    onChange={(e) => setChurchPresidenteNome(e.target.value)}
                    placeholder="Nome do presidente (exibido na carteirinha)"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Representante legal
                  </label>
                  <input
                    type="text"
                    value={churchLegalRepName}
                    onChange={(e) => setChurchLegalRepName(e.target.value)}
                    placeholder="Nome do responsável legal"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    CPF do representante legal
                  </label>
                  <input
                    type="text"
                    value={churchLegalRepCpf}
                    onChange={(e) => setChurchLegalRepCpf(formatDocumentMask(e.target.value))}
                    placeholder="000.000.000-00"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-accent-ink focus:outline-none"
                  />
                </div>
              </div>

              {churchError && (
                <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {churchError}
                </p>
              )}
              {churchSuccess && (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                  {churchSuccess}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={
                    churchSaving ||
                    (churchNome.trim() === churchInitialSnapshot.nome &&
                      churchPresidenteNome.trim() === churchInitialSnapshot.presidenteNome &&
                      churchEmail.trim() === churchInitialSnapshot.email &&
                      churchPhone.trim() === churchInitialSnapshot.phone &&
                      churchDocument.trim() === churchInitialSnapshot.document &&
                      churchAddress.trim() === churchInitialSnapshot.address &&
                      churchLegalRepName.trim() === churchInitialSnapshot.legalRepName &&
                      churchLegalRepCpf.trim() === churchInitialSnapshot.legalRepCpf)
                  }
                  className="inline-flex items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-xs transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {churchSaving ? "Salvando..." : "Salvar dados da igreja"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {activeTab === "segmentos" && (
        <div className="space-y-6">
          <LiturgiaEscalasSettings mode="segmentos" />
        </div>
      )}

      {activeTab === "usuarios" && (
        <div className="flex flex-wrap items-center justify-end gap-3">
            {maxAdminStaffUsers !== null && (
              <button
                type="button"
                onClick={() =>
                  setManagerLimitGate({
                    currentCount: activeManagersCount,
                    maxCount: maxAdminStaffUsers,
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  activeManagersCount >= maxAdminStaffUsers
                    ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
                title={`Limite de gestores (ADMIN + STAFF) no plano ${getPlanLabel(currentUser?.tenant?.plano)}`}
              >
                <span>
                  Gestores: {activeManagersCount}/{maxAdminStaffUsers}
                </span>
                <span className="text-[11px] opacity-80">
                  ({getPlanLabel(currentUser?.tenant?.plano)})
                </span>
              </button>
            )}
            <button
              onClick={openCreate}
              className="flex w-full items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-brand-foreground bg-brand hover:bg-brand-hover rounded-xl shadow-sm transition-all sm:w-auto sm:my-2"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4v16m8-8H4"
                />
              </svg>
              {t("users.new")}
            </button>
          </div>
        )}

      {activeTab === "usuarios" &&
        createdActivationLink &&
        createdActivationUser && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-2xs">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-amber-900">
                  Usuario criado aguardando ativacao
                </h3>
                <p className="mt-1 text-sm text-amber-800 break-all">
                  {createdActivationLink}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyActivationInvitation(
                    createdActivationUser,
                    createdActivationLink,
                  )
                }
                className="inline-flex items-center justify-center rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-700"
              >
                Copiar mensagem de boas-vindas
              </button>
            </div>
          </section>
        )}

      {activeTab === "audit" && (
        <div ref={auditLogsTopRef as unknown as React.RefObject<HTMLDivElement>}>
          <FilterShell
            onSubmit={handleAuditFilterSubmit}
            actions={
              <FilterActions
                clearLabel={t("users.filters.clear")}
                reloadLabel={tCommon("reload")}
                onClear={() => handleClearAuditFilters()}
                onReload={() => loadAuditLogs(auditPage)}
                loading={auditLoading}
              />
            }
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FilterSelect
                id="audit-action"
                label={t("audit.filters.operation")}
                value={auditFilterState.acao}
                onChange={(event) => setAuditFilterField("acao", event.target.value)}
              >
                {auditActionOptions.map((option) => (
                  <option
                    key={option.value || "all-actions"}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect
                id="audit-resource"
                label={t("audit.filters.resource")}
                value={auditFilterState.entidade}
                onChange={(event) => setAuditFilterField("entidade", event.target.value)}
              >
                {auditResourceOptions.map((option) => (
                  <option
                    key={option.value || "all-resources"}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect
                id="audit-operator"
                label={t("audit.filters.operator")}
                value={auditFilterState.operador}
                onChange={(event) => setAuditFilterField("operador", event.target.value)}
              >
                {auditOperatorOptions.map((option) => (
                  <option
                    key={option.value || "all-operators"}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}
              </FilterSelect>
            </div>
          </FilterShell>
        </div>
      )}

      {activeTab === "usuarios" && (
        <FilterShell
          onSubmit={handleUserFilterSubmit}
          actions={
            <FilterActions
              clearLabel={t("users.filters.clear")}
              reloadLabel={tCommon("reload")}
              onClear={() => handleClearUserFilters()}
              onReload={loadUsers}
              loading={usersLoading}
              isDebouncing={isUserDebouncing}
            />
          }
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <FilterInput
              id="user-search"
              type="search"
              label={t("users.filters.searchLabel")}
              value={userFilterState.search}
              onChange={(event) => setUserFilterField("search", event.target.value)}
              placeholder={t("users.filters.searchPlaceholder")}
            />
            <FilterSelect
              id="user-role"
              label={t("users.filters.roleLabel")}
              value={userFilterState.role}
              onChange={(event) => setUserFilterField("role", event.target.value as UserFilterState["role"])}
            >
              <option value="">{t("users.filters.allRoles")}</option>
              <option value="ADMIN">{tCommon("roles.ADMIN")}</option>
              <option value="STAFF">{tCommon("roles.STAFF")}</option>
              <option value="BASIC">{tCommon("roles.BASIC")}</option>
            </FilterSelect>
            <FilterSelect
              id="user-status"
              label={t("users.filters.statusLabel")}
              value={userFilterState.status}
              onChange={(event) => setUserFilterField("status", event.target.value as UserFilterState["status"])}
            >
              <option value="">{t("users.filters.allStatuses")}</option>
              <option value="PENDING">{t("users.status.pending")}</option>
              <option value="ACTIVE">{t("users.status.active")}</option>
              <option value="DISABLED">{t("users.status.inactive")}</option>
            </FilterSelect>
          </div>
        </FilterShell>
      )}

      {activeTab === "usuarios" ? (
        <DataTable
          columns={userColumns}
          data={pagedUsers}
          loading={usersLoading}
          sort={userSort}
          onSortChange={(s) => {
            setUserSort(s);
            setUserPage(1);
          }}
          currentPage={userPage}
          totalItems={filteredUsers.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setUserPage}
          emptyTitle={Object.values(userFilters).some(Boolean) ? t("users.noResults") : t("users.noUsers")}
          emptyDescription={Object.values(userFilters).some(Boolean) ? t("users.noResultsDesc") : t("users.noUsersDesc")}
          renderMobileCard={(user) => (
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-gray-800 truncate">
                    {user.nome}
                  </h3>
                  <p className="text-sm text-gray-500 truncate">{user.email}</p>
                  {user.telefoneLogin && (
                    <p className="text-xs text-gray-400 truncate">
                      {t("users.columns.loginPhone")}: {user.telefoneLogin}
                    </p>
                  )}
                </div>
                <div className="shrink-0">{renderUserStatusBadge(user)}</div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-400 font-medium">
                <div className="flex items-center gap-1.5">
                  <span>{t("users.columns.role")}:</span>
                  {renderUserRoleBadge(user)}
                </div>
                <span>
                  {t("users.columns.registeredAt")}:{" "}
                  {formatDateTime(user.createdAt)}
                </span>
                {user.membro && (
                  <span className="min-w-0 truncate">
                    {t("users.columns.member")}: {user.membro.nome}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                {user.status === "PENDING" && (
                  <button
                    onClick={() =>
                      activationLinksByUser[user.id]
                        ? copyActivationLink(user)
                        : regenerateActivationLink(user)
                    }
                    disabled={activationLinkLoadingId === user.id}
                    title={
                      activationLinksByUser[user.id]
                        ? "Copiar convite de ativacao"
                        : "Gerar link de ativacao"
                    }
                    className="p-2 border border-amber-100 hover:bg-amber-50 rounded-xl text-amber-600 transition-all flex items-center justify-center disabled:opacity-60"
                  >
                    {activationLinkLoadingId === user.id ? (
                      <svg
                        className="w-4 h-4 animate-spin"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                        />
                      </svg>
                    ) : (
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.5 6H15a3 3 0 010 6h-1.5m-3 0H9a3 3 0 010-6h1.5m-3 6h9"
                        />
                      </svg>
                    )}
                  </button>
                )}
                <button
                  onClick={() => openEdit(user)}
                  title={t("users.editTooltip")}
                  className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl text-blue-600 bg-white transition-all hover:bg-blue-50 flex items-center justify-center"
                >
                  <svg
                    className="w-4 h-4 text-blue-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                    />
                  </svg>
                </button>
                {user.id !== currentUser?.id && (
                  <button
                    onClick={() => setDeletingUser(user)}
                    title={t("users.deactivateTooltip")}
                    className="p-2 border border-red-100 hover:bg-red-50 rounded-xl text-red-500 transition-all flex items-center justify-center"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          )}
        />
      ) : activeTab === "audit" ? (
        <DataTable
          columns={auditColumns}
          data={auditLogs}
          loading={auditLoading}
          currentPage={auditPage}
          totalItems={auditTotal}
          itemsPerPage={itemsPerPage}
          onPageChange={handleAuditPageChange}
          emptyTitle={t("audit.noLogs")}
          emptyDescription={t("audit.noLogsDesc")}
          renderMobileCard={(log) => (
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-gray-800 truncate">
                    {getAuditOperatorName(log)}
                  </h3>
                  {log.user?.email && (
                    <p className="text-sm text-gray-500 truncate">
                      {log.user.email}
                    </p>
                  )}
                </div>
                <div className="shrink-0">{renderAuditOperationBadge(log)}</div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-400 font-medium">
                <span>{formatDateTime(log.createdAt)}</span>
                <span>{getAuditResourceLabel(log.entidade)}</span>
                {log.ipAddress && (
                  <span className="font-mono">{log.ipAddress}</span>
                )}
              </div>
            </div>
          )}
        />
      ) : null}

      <UsuarioModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        usuario={editingUser}
        currentUserId={currentUser?.id}
        canManageFinance={Boolean(
          canFinance &&
            (currentUser?.financeCanManage || currentUser?.financeCanBootstrap),
        )}
        financeBootstrapOnly={Boolean(
          canFinance &&
            currentUser?.financeCanBootstrap &&
            !currentUser?.financeHasManager,
        )}
      />

      <PlanUpgradeGate
        variant="modal"
        open={Boolean(managerLimitGate)}
        onClose={() => setManagerLimitGate(null)}
        limit="maxAdminStaffUsers"
        currentCount={managerLimitGate?.currentCount}
        maxCount={managerLimitGate?.maxCount}
        requiredPlan={managerLimitGate?.requiredPlan}
        currentPlan={currentUser?.tenant?.plano}
        tenantName={currentUser?.tenant?.nome}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingUser)}
        title={t("deactivate.title")}
        description={deletingUser ? t("deactivate.message", { name: deletingUser.nome }) : ""}
        confirmLabel={t("deactivate.confirm")}
        cancelLabel={t("deactivate.cancel")}
        loading={deleteLoading}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
}
