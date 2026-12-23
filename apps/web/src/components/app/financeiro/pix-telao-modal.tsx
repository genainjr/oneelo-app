"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, LoaderCircle, QrCode, X } from "lucide-react";
import { api } from "@/lib/api";
import {
  PIX_KEY_TYPE_LABELS,
  formatPixKeyForDisplay,
} from "@/lib/pix-brcode";
import { downloadPixTelaoPng } from "@/lib/pix-telao-export";
import type { TenantPixConfigResponse } from "@/app/(dashboard)/financeiro/financeiro-shared";

interface PixTelaoModalProps {
  isOpen: boolean;
  churchName: string;
  churchLogoUrl?: string | null;
  churchSlug?: string | null;
  onClose: () => void;
}

const MAX_ADDITIONAL_INFO_LENGTH = 240;

export function PixTelaoModal({
  isOpen,
  churchName,
  churchLogoUrl,
  churchSlug,
  onClose,
}: PixTelaoModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<TenantPixConfigResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [additionalInfo, setAdditionalInfo] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError("");
    setData(null);
    setQrDataUrl(null);
    setAdditionalInfo("");

    api
      .get<TenantPixConfigResponse>("/api/financeiro/pix-config")
      .then(async (res) => {
        if (!active) return;
        setData(res);
        if (res.brCode) {
          const url = await QRCode.toDataURL(res.brCode, {
            width: 512,
            margin: 2,
            errorCorrectionLevel: "M",
          });
          if (active) setQrDataUrl(url);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Não foi possível carregar o QR Code PIX.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const config = data?.config ?? null;
  const brCode = data?.brCode ?? null;
  const formattedKey = config ? formatPixKeyForDisplay(config.pixKeyType, config.pixKey) : "";
  const trimmedAdditionalInfo = additionalInfo.trim();

  async function handleCopyKey() {
    if (!config?.pixKey) return;
    try {
      await navigator.clipboard.writeText(config.pixKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handleDownloadPng() {
    if (!config || !brCode) return;
    setDownloadingPng(true);
    try {
      await downloadPixTelaoPng({
        churchName,
        churchLogoUrl,
        churchSlug,
        brCode,
        pixKeyTypeLabel: PIX_KEY_TYPE_LABELS[config.pixKeyType],
        formattedKey,
        merchantName: config.merchantName,
        merchantCity: config.merchantCity,
        additionalInfo: trimmedAdditionalInfo,
      });
    } finally {
      setDownloadingPng(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Projeção Telão PIX"
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-white"
    >
      {/* Barra superior discreta */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
            <QrCode className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">Modo Projeção · Telão PIX</p>
            <p className="truncate text-xs text-zinc-400">
              Pressione ESC para sair da projeção
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {config && brCode && (
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={downloadingPng}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
            >
              {downloadingPng ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Baixar QR Code (PNG)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Telão PIX"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Campo opcional de texto livre exclusivo do modo Telão */}
      {config && brCode && qrDataUrl && (
        <div className="border-b border-zinc-800/60 bg-zinc-900/50 px-5 py-3 sm:px-8">
          <div className="mx-auto flex max-w-4xl flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="pix-telao-additional-info"
                className="text-xs font-semibold text-zinc-300"
              >
                Informações adicionais no Telão (opcional)
              </label>
              <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                {additionalInfo.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdditionalInfo("")}
                    className="font-semibold text-zinc-300 transition hover:text-white"
                  >
                    Limpar
                  </button>
                )}
                <span>
                  {additionalInfo.length}/{MAX_ADDITIONAL_INFO_LENGTH}
                </span>
              </div>
            </div>
            <textarea
              id="pix-telao-additional-info"
              rows={2}
              maxLength={MAX_ADDITIONAL_INFO_LENGTH}
              value={additionalInfo}
              onChange={(event) => setAdditionalInfo(event.target.value)}
              placeholder="Ex.: Campanha de Missões, coloque na descrição..."
              className="w-full resize-none rounded-xl border border-zinc-700/80 bg-zinc-950/90 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
        </div>
      )}

      {/* Área principal de projeção */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8">
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-zinc-300">
            <LoaderCircle className="h-8 w-8 animate-spin" />
            <p className="text-sm font-medium">Preparando projeção PIX...</p>
          </div>
        ) : error ? (
          <div className="max-w-md rounded-2xl border border-red-500/30 bg-red-950/50 p-6 text-center text-sm text-red-200">
            {error}
          </div>
        ) : !config || !brCode || !qrDataUrl ? (
          <div className="max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center space-y-2">
            <QrCode className="mx-auto h-10 w-10 text-zinc-500" />
            <h3 className="text-lg font-bold text-white">PIX ainda não configurado</h3>
            <p className="text-sm text-zinc-400">
              Peça ao Gestor Financeiro para configurar a chave PIX da igreja em <strong>Configurar PIX</strong>.
            </p>
          </div>
        ) : (
          <div className="flex w-full max-w-4xl flex-col items-center gap-8 md:flex-row md:justify-center md:gap-12">
            <div className="rounded-3xl bg-white p-5 shadow-2xl shadow-black/60 sm:p-7">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt={`QR Code PIX ${churchName}`}
                className="h-64 w-64 sm:h-80 sm:w-80 md:h-96 md:w-96"
              />
            </div>

            <div className="flex max-w-md flex-col items-center text-center md:items-start md:text-left space-y-5">
              {churchLogoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={churchLogoUrl}
                  alt={churchName}
                  className="h-16 w-16 rounded-2xl border border-zinc-700 bg-white object-cover"
                />
              )}

              <div className="space-y-2">
                <span className="inline-flex rounded-full bg-brand px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-brand-foreground">
                  Dízimos e Ofertas · PIX
                </span>
                <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  {churchName}
                </h2>
                <p className="text-base text-zinc-300">
                  Aponte a câmera do aplicativo do seu banco para o QR Code ao lado ou utilize a chave abaixo:
                </p>
              </div>

              <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Chave {PIX_KEY_TYPE_LABELS[config.pixKeyType]}
                </p>
                <p className="break-all font-mono text-xl font-bold text-white sm:text-2xl">
                  {formattedKey}
                </p>
                <p className="text-xs text-zinc-400">
                  Recebedor: {config.merchantName} · {config.merchantCity}
                </p>
              </div>

              {trimmedAdditionalInfo && (
                <div
                  className="w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 text-left"
                  style={{ borderLeftWidth: "5px", borderLeftColor: "var(--theme-brand)" }}
                >
                  <p className="whitespace-pre-line break-words text-base font-medium leading-relaxed text-zinc-100 sm:text-lg">
                    {trimmedAdditionalInfo}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleCopyKey()}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800"
              >
                {copiedKey ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Chave copiada!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar chave PIX
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
