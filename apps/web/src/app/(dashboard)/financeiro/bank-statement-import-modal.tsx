"use client";

import { useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, UploadCloud, X } from "lucide-react";
import { api } from "@/lib/api";
import type { FinancialAccount, FinancialCategory } from "./financeiro-shared";

interface PreviewRow {
  rowIndex: number;
  externalTransactionId: string | null;
  date: string;
  type: "INCOME" | "EXPENSE";
  amount: number;
  description: string;
  importHash: string;
  reason?: string;
  suggestedCategoryId?: string | null;
}

interface SuggestedMatch {
  statementRow: PreviewRow;
  pendingTransaction: {
    id: string;
    description: string | null;
    date: string;
    amount: number;
    categoryName: string | null;
  };
}

interface PreviewResponse {
  fileName: string;
  fileFormat: "OFX" | "CSV" | "XLSX";
  accountId: string;
  accountName: string;
  summary: {
    totalRows: number;
    duplicatesCount: number;
    suggestedMatchesCount: number;
    newTransactionsCount: number;
  };
  duplicates: PreviewRow[];
  suggestedMatches: SuggestedMatch[];
  newTransactions: PreviewRow[];
}

interface BankStatementImportModalProps {
  open: boolean;
  mode?: "modal" | "inline";
  onClose: () => void;
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  onSuccess: () => void;
}

export function BankStatementImportModal({
  open,
  mode = "modal",
  onClose,
  accounts,
  categories,
  onSuccess,
}: BankStatementImportModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [accountId, setAccountId] = useState<string>(accounts[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);

  const [selectedMatches, setSelectedMatches] = useState<Record<string, boolean>>({});
  const [selectedNew, setSelectedNew] = useState<Record<number, boolean>>({});
  const [newCategories, setNewCategories] = useState<Record<number, string>>({});
  const [newDescriptions, setNewDescriptions] = useState<Record<number, string>>({});
  const [confirmResult, setConfirmResult] = useState<{
    createdCount: number;
    reconciledCount: number;
    ignoredCount: number;
  } | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setStep(1);
    setFile(null);
    setError(null);
    setPreview(null);
    setConfirmResult(null);
    onClose();
  };

  const handlePreview = async () => {
    if (!accountId || !file) {
      setError("Selecione uma conta e um arquivo de extrato (.ofx, .csv ou .xlsx).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("accountId", accountId);

      const data = await api.post<PreviewResponse>("/financeiro/extrato/preview", formData);
      setPreview(data);

      const matchMap: Record<string, boolean> = {};
      data.suggestedMatches.forEach((m) => {
        matchMap[m.pendingTransaction.id] = true;
      });
      setSelectedMatches(matchMap);

      const newMap: Record<number, boolean> = {};
      const catMap: Record<number, string> = {};
      const descMap: Record<number, string> = {};
      data.newTransactions.forEach((row) => {
        newMap[row.rowIndex] = true;
        const fallbackCat =
          categories.find((c) => c.type === row.type)?.id ?? categories[0]?.id ?? "";
        catMap[row.rowIndex] = row.suggestedCategoryId || fallbackCat;
        descMap[row.rowIndex] = row.description;
      });
      setSelectedNew(newMap);
      setNewCategories(catMap);
      setNewDescriptions(descMap);
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao processar arquivo de extrato.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview) return;
    setLoading(true);
    setError(null);
    try {
      const reconcileMatches = preview.suggestedMatches
        .filter((m) => selectedMatches[m.pendingTransaction.id])
        .map((m) => ({
          transactionId: m.pendingTransaction.id,
          date: m.statementRow.date,
          externalTransactionId: m.statementRow.externalTransactionId,
          importHash: m.statementRow.importHash,
        }));

      const createTransactions = preview.newTransactions
        .filter((row) => selectedNew[row.rowIndex])
        .map((row) => ({
          date: row.date,
          type: row.type,
          amount: row.amount,
          description: newDescriptions[row.rowIndex] || row.description,
          categoryId: newCategories[row.rowIndex],
          externalTransactionId: row.externalTransactionId,
          importHash: row.importHash,
        }));

      const ignoredCount =
        preview.duplicates.length +
        (preview.suggestedMatches.length - reconcileMatches.length) +
        (preview.newTransactions.length - createTransactions.length);

      const res = await api.post<{
        createdCount: number;
        reconciledCount: number;
        ignoredCount: number;
      }>("/financeiro/extrato/confirm", {
        accountId: preview.accountId,
        fileName: preview.fileName,
        fileFormat: preview.fileFormat,
        totalRows: preview.summary.totalRows,
        ignoredCount,
        reconcileMatches,
        createTransactions,
      });

      setConfirmResult(res);
      setStep(3);
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao confirmar importação.");
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <div
      className={
        mode === "inline"
          ? "flex w-full flex-col rounded-xl border border-gray-200 bg-white shadow-xs"
          : "flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl bg-white shadow-xl"
      }
    >
      <div className="flex items-center justify-between border-b px-6 py-4">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-semibold text-slate-900">
            Importar Extrato Bancário e Conciliar
          </h2>
        </div>
        {mode === "modal" && (
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

        <div className="flex items-center gap-4 border-b bg-slate-50 px-6 py-2.5 text-xs font-medium text-slate-600">
          <span className={step === 1 ? "text-emerald-700 font-semibold" : ""}>
            1. Upload do Extrato
          </span>
          <span>→</span>
          <span className={step === 2 ? "text-emerald-700 font-semibold" : ""}>
            2. Conferência e Conciliação
          </span>
          <span>→</span>
          <span className={step === 3 ? "text-emerald-700 font-semibold" : ""}>
            3. Confirmação
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Conta Bancária de Destino
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Arquivo do Extrato (OFX, CSV ou XLSX)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 hover:border-emerald-500">
                  <UploadCloud className="mb-2 h-8 w-8 text-slate-400" />
                  <span className="text-sm font-medium text-slate-700">
                    {file ? file.name : "Clique para selecionar o arquivo"}
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    Suporta OFX (SGML/XML), CSV (; ou ,) e XLSX
                  </span>
                  <input
                    type="file"
                    accept=".ofx,.qfx,.csv,.xlsx"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>
          )}

          {step === 2 && preview && (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Duplicados / Ignorados</div>
                  <div className="text-lg font-bold text-slate-700">
                    {preview.summary.duplicatesCount}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="text-xs text-amber-700">Vínculos Sugeridos</div>
                  <div className="text-lg font-bold text-amber-800">
                    {preview.summary.suggestedMatchesCount}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-xs text-emerald-700">Novas Movimentações</div>
                  <div className="text-lg font-bold text-emerald-800">
                    {preview.summary.newTransactionsCount}
                  </div>
                </div>
              </div>

              {preview.suggestedMatches.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">
                    Vínculos Sugeridos com Pendências (Dar Baixa)
                  </h3>
                  <div className="space-y-2">
                    {preview.suggestedMatches.map((m) => (
                      <label
                        key={m.pendingTransaction.id}
                        className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedMatches[m.pendingTransaction.id])}
                            onChange={(e) =>
                              setSelectedMatches((prev) => ({
                                ...prev,
                                [m.pendingTransaction.id]: e.target.checked,
                              }))
                            }
                          />
                          <div>
                            <div className="font-medium text-slate-900">
                              {m.statementRow.description}
                            </div>
                            <div className="text-xs text-slate-500">
                              Pendente: {m.pendingTransaction.description || "Sem descrição"} (
                              {m.pendingTransaction.date})
                            </div>
                          </div>
                        </div>
                        <span className="font-semibold text-slate-900">
                          R$ {m.statementRow.amount.toFixed(2)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {preview.newTransactions.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">
                    Novas Movimentações do Extrato
                  </h3>
                  <div className="space-y-2">
                    {preview.newTransactions.map((row) => (
                      <div
                        key={row.rowIndex}
                        className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selectedNew[row.rowIndex])}
                          onChange={(e) =>
                            setSelectedNew((prev) => ({
                              ...prev,
                              [row.rowIndex]: e.target.checked,
                            }))
                          }
                        />
                        <span className="w-24 text-xs text-slate-500">{row.date}</span>
                        <input
                          type="text"
                          value={newDescriptions[row.rowIndex] ?? row.description}
                          onChange={(e) =>
                            setNewDescriptions((prev) => ({
                              ...prev,
                              [row.rowIndex]: e.target.value,
                            }))
                          }
                          className="min-w-[180px] flex-1 rounded border border-slate-200 px-2 py-1 text-sm"
                        />
                        <select
                          value={newCategories[row.rowIndex] ?? ""}
                          onChange={(e) =>
                            setNewCategories((prev) => ({
                              ...prev,
                              [row.rowIndex]: e.target.value,
                            }))
                          }
                          className="rounded border border-slate-200 px-2 py-1 text-sm"
                        >
                          {categories
                            .filter((c) => c.type === row.type)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                        <span
                          className={`w-28 text-right font-semibold ${
                            row.type === "INCOME" ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {row.type === "INCOME" ? "+" : "-"} R$ {row.amount.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {preview.duplicates.length > 0 && (
                <details className="rounded-lg border bg-slate-50 p-3 text-sm">
                  <summary className="cursor-pointer font-medium text-slate-700">
                    Já Conciliados / Duplicados ({preview.duplicates.length} ignorados)
                  </summary>
                  <div className="mt-2 space-y-1 text-xs text-slate-500">
                    {preview.duplicates.map((d) => (
                      <div key={d.rowIndex} className="flex justify-between">
                        <span>
                          {d.date} — {d.description} ({d.reason})
                        </span>
                        <span>R$ {d.amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}

          {step === 3 && confirmResult && (
            <div className="flex flex-col items-center py-8 text-center">
              <CheckCircle2 className="mb-3 h-12 w-12 text-emerald-600" />
              <h3 className="text-lg font-semibold text-slate-900">
                Extrato importado com sucesso!
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                {confirmResult.createdCount} novos lançamentos criados,{" "}
                {confirmResult.reconciledCount} pendências conciliadas e{" "}
                {confirmResult.ignoredCount} itens ignorados.
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t px-6 py-4">
          {step === 1 && (
            <>
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handlePreview}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Analisar Extrato
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirm}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmar Importação
              </button>
            </>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Concluir
            </button>
          )}
        </div>
      </div>
  );

  if (mode === "inline") {
    return content;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      {content}
    </div>
  );
}
