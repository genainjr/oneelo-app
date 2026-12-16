'use client';

import { useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import {
  downloadBillingContractPdf,
  formatBillingDate,
  getBillingContractPreview,
} from '@/lib/billing';
import type { ContractDocumentPreview } from '@/types';

export function ContractDynamicHeader() {
  const [preview, setPreview] = useState<ContractDocumentPreview | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    getBillingContractPreview()
      .then((data) => setPreview(data))
      .catch(() => undefined);
  }, []);

  if (!preview) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadBillingContractPdf();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mb-6 space-y-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold uppercase tracking-wide text-blue-900">
          Dados da Contratante e Assinatura
        </p>
        <button
          type="button"
          disabled={downloading}
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {downloading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          Baixar Contrato (PDF)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <p>
          <strong>Razão Social / Igreja:</strong> {preview.contractor.legalName}
        </p>
        <p>
          <strong>CNPJ:</strong> {preview.contractor.cnpj}
        </p>
        <p className="sm:col-span-2">
          <strong>Endereço:</strong> {preview.contractor.address}
        </p>
        <p>
          <strong>Representante Legal:</strong>{' '}
          {preview.contractor.representativeName} (CPF:{' '}
          {preview.contractor.representativeCpf})
        </p>
        <p>
          <strong>Plano / Limite:</strong> {preview.plan.planName} (
          {preview.plan.memberLimitLabel})
        </p>
        <p>
          <strong>Modalidade / Valor:</strong> {preview.plan.billingCycleLabel}{' '}
          — {preview.plan.priceLabel}
        </p>
        <p>
          <strong>Vigência:</strong> Início{' '}
          {formatBillingDate(preview.plan.startDate)} • Renovação{' '}
          {formatBillingDate(preview.plan.renewalDate)}
        </p>
        {preview.acceptance.accepted && (
          <p className="sm:col-span-2 text-emerald-800">
            <strong>Aceite Eletrônico:</strong>{' '}
            {formatBillingDate(preview.acceptance.acceptedAt)} por{' '}
            {preview.acceptance.acceptedByName ?? 'Administrador'} (
            {preview.acceptance.acceptedByEmail ?? '—'})
          </p>
        )}
      </div>
    </div>
  );
}
