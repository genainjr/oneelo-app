'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Search, Users, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/app/empty-state';
import { InitialsAvatar } from '@/components/app/initials-avatar';
import { getMembroPrintName } from '@/components/app/membro-search-combobox';
import { ModalError, ModalShell } from '@/components/app/modal-shell';
import {
  getMembrosSemGrupo,
  type MembroSemGrupoItem,
} from '@/hooks/use-grupos';
import { buildWhatsappUrl } from '@/lib/grupos-summary-cards';
import { formatPhone, includesNormalizedText } from '@/lib/utils';

interface GrupoUnassignedMembersModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Modal read-only para ADMIN/STAFF consultar membros ativos sem vínculo em grupo ativo.
 */
export function GrupoUnassignedMembersModal({
  open,
  onClose,
}: GrupoUnassignedMembersModalProps) {
  const t = useTranslations('groups');
  const [members, setMembers] = useState<MembroSemGrupoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMembrosSemGrupo();
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('unassignedLoadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setSearch('');
      void loadMembers();
    });
  }, [open, loadMembers]);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return members;
    return members.filter(
      (m) =>
        includesNormalizedText(getMembroPrintName(m), q) ||
        includesNormalizedText(m.nome, q) ||
        includesNormalizedText(m.email, q) ||
        includesNormalizedText(m.whatsapp, q),
    );
  }, [members, search]);

  return (
    <ModalShell
      isOpen={open}
      onClose={onClose}
      title={t('unassignedModalTitle')}
      description={t('unassignedModalDescription')}
      icon={<Users className="h-5 w-5" />}
      size="md"
      closeLabel={t('close')}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
        >
          {t('close')}
        </button>
      }
    >
      <ModalError message={error} />

      <div className="space-y-4 p-5 sm:p-6">
        {!loading && error && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void loadMembers()}
              className="text-xs font-semibold text-brand hover:underline"
            >
              {t('retry')}
            </button>
          </div>
        )}

        {members.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('unassignedSearchPlaceholder')}
              className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-8 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t('close')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:text-gray-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10 text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            title={
              members.length === 0
                ? t('unassignedEmptyTitle')
                : t('unassignedSearchEmptyTitle')
            }
            description={
              members.length === 0
                ? t('unassignedEmptyDescription')
                : undefined
            }
          />
        ) : (
          <ul className="max-h-[50vh] divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white">
            {filtered.map((member) => {
              const displayName = getMembroPrintName(member);
              const waUrl = buildWhatsappUrl(member.whatsapp);
              const contactLabel = [
                member.whatsapp ? formatPhone(member.whatsapp) : null,
                member.email || null,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <li
                  key={member.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <InitialsAvatar
                      name={displayName}
                      src={member.fotoUrl}
                      alt={displayName}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {displayName}
                      </p>
                      {contactLabel && (
                        <p className="truncate text-xs text-gray-500">
                          {contactLabel}
                        </p>
                      )}
                    </div>
                  </div>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
                    >
                      WhatsApp
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalShell>
  );
}
