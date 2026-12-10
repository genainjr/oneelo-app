'use client';

import { useState } from 'react';
import { Building2, CheckCircle2, Loader2 } from 'lucide-react';
import {
  formatDocumentMask,
  isValidCpfOrCnpj,
  upsertBillingProfile,
} from '@/lib/billing';
import type { BillingProfile } from '@/types';

interface BillingProfileFormProps {
  profile: BillingProfile | null;
  defaultLegalName?: string;
  defaultEmail?: string;
  onSaved: (saved: BillingProfile) => void;
}

export function BillingProfileForm({
  profile,
  defaultLegalName = '',
  defaultEmail = '',
  onSaved,
}: BillingProfileFormProps) {
  const [document, setDocument] = useState(
    profile?.document ? formatDocumentMask(profile.document) : '',
  );
  const [legalName, setLegalName] = useState(
    profile?.legalName ?? defaultLegalName,
  );
  const [billingEmail, setBillingEmail] = useState(
    profile?.billingEmail ?? defaultEmail,
  );
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(false);

    if (!isValidCpfOrCnpj(document)) {
      setError('Informe um CPF ou CNPJ válido.');
      return;
    }
    if (legalName.trim().length < 2) {
      setError('Informe o nome ou razão social para cobrança.');
      return;
    }

    setSaving(true);
    try {
      const saved = await upsertBillingProfile({
        document,
        legalName: legalName.trim(),
        billingEmail: billingEmail.trim(),
        phone: phone.trim() || undefined,
      });
      setSavedMsg(true);
      onSaved(saved);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar os dados de cobrança.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Building2 className="h-4 w-4" />
        </span>
        <div>
          <h3 className="text-base font-semibold text-gray-900">
            Dados de cobrança
          </h3>
          <p className="text-xs text-gray-500">
            CNPJ da igreja ou CPF do responsável financeiro (obrigatório para emissão de PIX, Boleto e Cartão).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            CPF ou CNPJ *
          </label>
          <input
            type="text"
            required
            value={document}
            onChange={(e) => setDocument(formatDocumentMask(e.target.value))}
            placeholder="00.000.000/0001-00"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            Nome completo ou Razão social *
          </label>
          <input
            type="text"
            required
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="Igreja Batista Central"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            E-mail financeiro *
          </label>
          <input
            type="email"
            required
            value={billingEmail}
            onChange={(e) => setBillingEmail(e.target.value)}
            placeholder="tesouraria@igreja.org.br"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            Telefone / WhatsApp (opcional)
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="(11) 99999-9999"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      </div>

      {error && (
        <p className="mt-3 text-xs font-medium text-red-600">{error}</p>
      )}
      {savedMsg && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Dados de cobrança salvos com sucesso.
        </p>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-brand-foreground shadow-sm transition hover:opacity-90 disabled:opacity-50"
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Salvar dados de cobrança
        </button>
      </div>
    </form>
  );
}
