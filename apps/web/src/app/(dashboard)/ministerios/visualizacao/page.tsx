"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Building2, ListChecks, LoaderCircle, Sparkles, Users } from "lucide-react";
import { useMinisterios } from "@/hooks/use-ministerios";
import { useFilterState } from "@/hooks/use-filter-state";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { EmptyState } from "@/components/app/empty-state";
import { EntityCard } from "@/components/app/entity-card";
import { FilterShell, FilterActions } from "@/components/app/filter-shell";
import { FilterInput, FilterSelect } from "@/components/app/filter-field";
import { getMemberDisplayName } from "@/components/app/escala-shared";
import { api } from "@/lib/api";
import { includesNormalizedText } from "@/lib/utils";
import type { Ministerio, MinisterioMembro, MinistryRole } from "@/types";

type MinisterioResumo = {
  membros: number;
};

export default function MinisteriosVisualizacaoPage() {
  const t = useTranslations("ministries");
  const { ministerios, loading, error, refetch } = useMinisterios();
  const [appliedFilter, setAppliedFilter] = useState({
    nome: "",
    estrutura: "",
  });
  const [resumo, setResumo] = useState<MinisterioResumo | null>(null);
  const [expandedMinisterioId, setExpandedMinisterioId] = useState<string | null>(null);
  const [detailsById, setDetailsById] = useState<Record<string, Ministerio>>({});
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);
  const [detailsErrorId, setDetailsErrorId] = useState<string | null>(null);

  const loadMembers = useCallback(async (ministerioId: string) => {
    setDetailsErrorId(null);
    setLoadingDetailsId(ministerioId);
    try {
      const detail = await api.get<Ministerio>(`/api/ministerios/${ministerioId}`);
      setDetailsById((current) => ({ ...current, [ministerioId]: detail }));
    } catch {
      setDetailsErrorId(ministerioId);
    } finally {
      setLoadingDetailsId(null);
    }
  }, []);

  const toggleMembers = useCallback(async (ministerioId: string) => {
    if (expandedMinisterioId === ministerioId) {
      setExpandedMinisterioId(null);
      return;
    }
    setExpandedMinisterioId(ministerioId);
    setDetailsErrorId(null);
    if (!detailsById[ministerioId]) await loadMembers(ministerioId);
  }, [detailsById, expandedMinisterioId, loadMembers]);

  const fetchResumo = useCallback(async () => {
    try {
      const data = await api.get<MinisterioResumo>("/api/ministerios/resumo");
      setResumo(data ?? null);
    } catch {
      setResumo(null);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchResumo();
    });
  }, [fetchResumo]);
  const {
    formState: filterState,
    setField: setFilterField,
    handleClear: handleClearFilters,
    handleSubmit: handleFilterSubmit,
    isDebouncing,
  } = useFilterState({
    initialState: {
      nome: "",
      estrutura: "",
    },
    debounceFields: [],
    debounceMs: 350,
    onApply: (filters) => {
      setAppliedFilter({
        nome: filters.nome,
        estrutura: filters.estrutura,
      });
    },
  });

  const stats = useMemo(() => {
    const total = ministerios.length;
    const membrosBrutos = ministerios.reduce(
      (acc, ministerio) => acc + (ministerio._count?.membros ?? 0),
      0,
    );
    const membros = resumo?.membros ?? membrosBrutos;
    const funcoes = ministerios.reduce(
      (acc, ministerio) => acc + (ministerio.funcoes?.length ?? 0),
      0,
    );
    const lideres = new Set(
      ministerios.flatMap((ministerio) =>
        (ministerio.membros || [])
          .filter(
            (item) =>
              item.role === "LEADER" || item.role === "ASSISTANT_LEADER",
          )
          .map((item) => item.membroId),
      ),
    ).size;
    return { total, membros, funcoes, lideres };
  }, [ministerios, resumo]);

  const ministriesSorted = useMemo(() => {
    return [...ministerios].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }, [ministerios]);

  const filteredMinistries = useMemo(() => {
    return ministriesSorted.filter((ministerio) => {
      const matchesName = includesNormalizedText(
        ministerio.nome,
        appliedFilter.nome,
      );
      if (!matchesName) return false;

      const hasLeader = (ministerio.membros || []).some(
        (item) => item.role === "LEADER" || item.role === "ASSISTANT_LEADER",
      );
      const hasFunctions = (ministerio.funcoes || []).length > 0;

      if (appliedFilter.estrutura === "leaders" && !hasLeader) return false;
      if (appliedFilter.estrutura === "functions" && !hasFunctions)
        return false;
      if (appliedFilter.estrutura === "empty" && (hasLeader || hasFunctions))
        return false;

      return true;
    });
  }, [ministriesSorted, appliedFilter.nome, appliedFilter.estrutura]);

  const handleReload = useCallback(async () => {
    await Promise.all([refetch(), fetchResumo()]);
  }, [fetchResumo, refetch]);

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={t("title")}
        description={t("view.pageDescription")}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={t("view.stats.total")}
          value={stats.total}
          icon={<Building2 className="w-5 h-5" />}
          color="brand"
        />
        <StatCard
          title={t("view.stats.members")}
          value={stats.membros}
          icon={<Users className="w-5 h-5" />}
          color="blue"
        />
        <StatCard
          title={t("view.stats.functions")}
          value={stats.funcoes}
          icon={<ListChecks className="w-5 h-5" />}
          color="emerald"
        />
        <StatCard
          title={t("view.stats.leaders")}
          value={stats.lideres}
          icon={<Sparkles className="w-5 h-5" />}
          color="amber"
        />
      </div>

      <FilterShell
        onSubmit={handleFilterSubmit}
        actions={
          <FilterActions
            clearLabel={t("view.filter.clear")}
            reloadLabel={t("reload")}
            onClear={() => {
              handleClearFilters({
                nome: "",
                estrutura: "",
              });
            }}
            onReload={handleReload}
            loading={loading}
            isDebouncing={isDebouncing}
          />
        }
      >
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 items-end">
          <FilterInput
            type="search"
            label={t("view.filter.nameLabel")}
            value={filterState.nome}
            onChange={(event) => setFilterField("nome", event.target.value)}
            placeholder={t("view.filter.namePlaceholder")}
          />
          <FilterSelect
            label={t("view.filter.structureLabel")}
            value={filterState.estrutura}
            onChange={(event) =>
              setFilterField("estrutura", event.target.value)
            }
          >
            <option value="">{t("view.filter.structureAll")}</option>
            <option value="leaders">{t("view.filter.structureLeaders")}</option>
            <option value="functions">
              {t("view.filter.structureFunctions")}
            </option>
            <option value="empty">{t("view.filter.structureEmpty")}</option>
          </FilterSelect>
        </div>
      </FilterShell>

      {error && (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleReload}
            className="font-semibold underline underline-offset-2"
          >
            {t("reload")}
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <EntityCard key={index} loading />
          ))}
        </div>
      ) : filteredMinistries.length === 0 ? (
        <EmptyState
          title={t("view.emptyTitle")}
          description={t("view.emptyDescription")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredMinistries.map((ministerio) => {
            const leaders = (ministerio.membros || [])
              .filter(
                (item) =>
                  item.role === "LEADER" || item.role === "ASSISTANT_LEADER",
              )
              .sort((a, b) => {
                const roleOrder: Record<MinistryRole, number> = {
                  LEADER: 0,
                  ASSISTANT_LEADER: 1,
                  MEMBER: 2,
                };
                const roleDiff = roleOrder[a.role] - roleOrder[b.role];
                if (roleDiff !== 0) return roleDiff;
                return getMemberDisplayName(a.membro).localeCompare(
                  getMemberDisplayName(b.membro),
                  "pt-BR",
                );
              });

            const isExpanded = expandedMinisterioId === ministerio.id;
            const detail = detailsById[ministerio.id];
            const detailedMembers = detail?.membros ?? [];
            const sortByName = (a: MinisterioMembro, b: MinisterioMembro) =>
              getMemberDisplayName(a.membro).localeCompare(getMemberDisplayName(b.membro), "pt-BR");
            const leadership = detailedMembers
              .filter((item) => item.role === "LEADER" || item.role === "ASSISTANT_LEADER")
              .sort((a, b) => {
                const roleOrder = { LEADER: 0, ASSISTANT_LEADER: 1, MEMBER: 2 };
                return roleOrder[a.role] - roleOrder[b.role] || sortByName(a, b);
              });
            const regularMembers = detailedMembers.filter((item) => item.role === "MEMBER").sort(sortByName);
            const scheduleTeam = regularMembers.filter((item) => item.podeSerEscalado);
            const otherMembers = regularMembers.filter((item) => !item.podeSerEscalado);

            const renderMemberGroup = (title: string, members: MinisterioMembro[], showRole = false) => (
              <div className="rounded-xl border border-gray-100 bg-white p-3">
                <p className="text-xs font-semibold text-gray-600">{title}</p>
                <div className="mt-2 space-y-2">
                  {members.length > 0 ? members.map((item) => (
                    <div key={`${ministerio.id}-${item.membroId}`} className="rounded-lg bg-gray-50 px-2.5 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-800">{getMemberDisplayName(item.membro)}</p>
                        {showRole && <span className="text-[11px] font-semibold text-accent-ink">{t(`members.roles.${item.role}` as Parameters<typeof t>[0])}</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.funcoesDisponiveis?.length ? item.funcoesDisponiveis.map(({ funcao }) => (
                          <span key={funcao.id} className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink">{funcao.nome}</span>
                        )) : ministerio.usaEscalas && item.podeSerEscalado ? (
                          <span className="text-[11px] text-gray-500">{t("view.allFunctions")}</span>
                        ) : null}
                      </div>
                    </div>
                  )) : <p className="text-sm text-gray-400">{t("view.noMembersInGroup")}</p>}
                </div>
              </div>
            );

            const numMembros = ministerio._count?.membros ?? 0;
            const cardLeaders = (ministerio.membros ?? [])
              .filter((mm) => mm.role === "LEADER" || mm.role === "ASSISTANT_LEADER")
              .map((mm) => ({
                id: `${ministerio.id}-${mm.membroId}-${mm.role}`,
                nome: getMemberDisplayName(mm.membro),
                role: mm.role,
              }))
              .filter((item): item is { id: string; nome: string; role: MinistryRole } => Boolean(item.nome));

            return (
              <div
                key={ministerio.id}
                className={`flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-gray-300 ${!ministerio.ativo ? "opacity-65" : ""}`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900">
                        {ministerio.nome}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            ministerio.ativo
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }`}
                        >
                          {ministerio.ativo ? t("status.active") : t("status.archived")}
                        </span>
                        <span className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                          {ministerio.usaEscalas ? "Usa escalas" : "Sem escalas"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {ministerio.descricao && (
                    <p className="mt-3 text-xs text-gray-500 line-clamp-2">
                      {ministerio.descricao}
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5 text-xs text-gray-600">
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-gray-400" />
                      {numMembros}{" "}
                      {numMembros === 1
                        ? t("view.membersSingular")
                        : t("view.membersPlural")}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <ListChecks className="h-3.5 w-3.5 text-gray-400" />
                      {(ministerio.funcoes || []).length}{" "}
                      {(ministerio.funcoes || []).length === 1 ? "função" : "funções"}
                    </p>
                  </div>

                  {cardLeaders.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {cardLeaders.map((leader) => (
                        <span
                          key={leader.id}
                          className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                        >
                          {leader.role === "LEADER" ? "Líder: " : "Co-líder: "}
                          {leader.nome}
                        </span>
                      ))}
                    </div>
                  )}

                  {(ministerio.funcoes || []).length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {ministerio.funcoes!.map((funcao) => (
                        <span
                          key={funcao.id}
                          className="rounded-md border border-accent-soft-border bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink"
                        >
                          {funcao.nome}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex justify-end border-t border-gray-100 pt-3">
                  <button
                    type="button"
                    onClick={() => void toggleMembers(ministerio.id)}
                    aria-expanded={isExpanded}
                    className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 shadow-xs transition hover:bg-gray-50"
                  >
                    {isExpanded ? t("view.hideMembers") : t("view.showMembers")}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
                    {!ministerio.usaEscalas && <p className="rounded-lg bg-gray-100 px-2.5 py-2 text-xs font-semibold text-gray-600">{t("view.doesNotUseSchedules")}</p>}
                    {loadingDetailsId === ministerio.id ? (
                      <div className="flex items-center gap-2 py-3 text-sm text-gray-500"><LoaderCircle className="h-4 w-4 animate-spin" />{t("view.loadingMembers")}</div>
                    ) : detailsErrorId === ministerio.id ? (
                      <div className="flex items-center justify-between gap-3 py-2 text-sm text-red-600">
                        <span>{t("view.membersLoadError")}</span>
                        <button type="button" onClick={() => void loadMembers(ministerio.id)} className="font-semibold underline">{t("view.retryMembers")}</button>
                      </div>
                    ) : detail ? (
                      <>
                        {renderMemberGroup(t("view.sections.leaders"), leadership, true)}
                        {ministerio.usaEscalas ? <>
                          {renderMemberGroup(t("view.sections.scheduleTeam"), scheduleTeam)}
                          {renderMemberGroup(t("view.sections.otherMembers"), otherMembers)}
                        </> : renderMemberGroup(t("view.sections.members"), regularMembers)}
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
