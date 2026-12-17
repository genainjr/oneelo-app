'use client';

import Link from 'next/link';
import { Building2, ExternalLink } from 'lucide-react';
import { formatDocumentMask } from '@/lib/billing';
import type { BillingProfile } from '@/types';

interface BillingProfileFormProps {
  profile: BillingProfile | null;
  defaultLegalName?: string;
  defaultEmail?: string;
  onSaved?: (saved: BillingProfile) => void;
}

export function BillingProfileForm({
  profile,
  defaultLegalName = '',
  defaultEmail = '',
}: BillingProfileFormProps) {
  const legalName = profile?.legalName || defaultLegalName || '—';
  const document = profile?.document ? formatDocumentMask(profile.document) : '—';
  const email = profile?.billingEmail || defaultEmail || '—';
  const phone = profile?.phone || '—';
  const address = profile?.address || '—';
  const legalRepresentativeName = profile?.legalRepresentativeName || '—';
  const legalRepresentativeCpf = profile?.legalRepresentativeCpf
    ? formatDocumentMask(profile.legalRepresentativeCpf)
    : '—';

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <Building2 className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              Dados de cobrança e contrato
            </h3>
            <p className="text-xs text-gray-500">
              Informações cadastrais da igreja utilizadas para cobranças e contrato.
            </p>
          </div>
        </div>

        <Link
          href="/configuracoes?tab=igreja"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-2xs transition hover:bg-gray-50"
        >
          <span>Editar em Dados da Igreja</span>
          <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            Nome / Razão Social
          </span>
          <p className="mt-0.5 text-sm font-medium text-gray-900 break-words">
            {legalName}
          </p>
        </div>

        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            CNPJ / CPF
          </span>
          <p className="mt-0.5 text-sm font-mono text-gray-900">
            {document}
          </p>
        </div>

        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            E-mail
          </span>
          <p className="mt-0.5 text-sm text-gray-900 break-all">
            {email}
          </p>
        </div>

        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            Telefone / WhatsApp
          </span>
          <p className="mt-0.5 text-sm text-gray-900">
            {phone}
          </p>
        </div>

        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 sm:col-span-2">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            Endereço
          </span>
          <p className="mt-0.5 text-sm text-gray-900 break-words">
            {address}
          </p>
        </div>

        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            Representante legal
          </span>
          <p className="mt-0.5 text-sm text-gray-900 break-words">
            {legalRepresentativeName}
          </p>
        </div>

        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            CPF do representante legal
          </span>
          <p className="mt-0.5 text-sm font-mono text-gray-900">
            {legalRepresentativeCpf}
          </p>
        </div>
      </div>
    </div>
  );
}
