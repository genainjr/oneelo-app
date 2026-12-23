"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { LoaderCircle, QrCode, X } from "lucide-react";
import { api } from "@/lib/api";
import {
  PIX_KEY_TYPE_LABELS,
  formatPixKeyForDisplay,
} from "@/lib/pix-brcode";
import type { TenantPixConfigResponse } from "@/app/(dashboard)/financeiro/financeiro-shared";

interface PixTelaoModalProps {
  isOpen: boolean;
  churchName: string;
  churchLogoUrl?: string | null;
  churchSlug?: string | null;
  additionalInfo?: string;
  onClose: () => void;
}

export function PixTelaoModal({
  isOpen,
  churchName,
  churchLogoUrl,
  churchSlug,
  additionalInfo,
  onClose,
}: PixTelaoModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<TenantPixConfigResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError("");
    setData(null);
    setQrDataUrl(null);

    api
      .get<TenantPixConfigResponse>("/api/financeiro/pix-config")
      .then(async (res) => {
        if (!active) return;
        setData(res);
        if (res.brCode) {
          const url = await QRCode.toDataURL(res.brCode, {
            width: 512,
            margin: 1,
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
  const trimmedAdditionalInfo = (additionalInfo ?? config?.pixTelaoInfo ?? "").trim();

  const telaoBackgroundStyle = {
    backgroundColor: "color-mix(in srgb, var(--theme-brand) 22%, #09090b)",
    backgroundImage:
      "radial-gradient(circle at 24% 45%, color-mix(in srgb, var(--theme-brand) 38%, transparent) 0%, transparent 56%), radial-gradient(circle at 84% 85%, color-mix(in srgb, var(--theme-brand) 24%, transparent) 0%, transparent 50%)",
  };

  const telaoCardStyle = {
    backgroundColor: "color-mix(in srgb, var(--theme-brand) 14%, rgba(9, 9, 11, 0.88))",
    borderColor: "color-mix(in srgb, var(--theme-brand) 36%, rgba(255, 255, 255, 0.14))",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Projeção Telão PIX"
      style={telaoBackgroundStyle}
      className="fixed inset-0 z-50 flex flex-col text-white"
    >
      {/* Botão discreto para sair da projeção */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar Telão PIX"
        className="fixed right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white/75 backdrop-blur-sm transition hover:bg-black/50 hover:text-white"
      >
        <X className="h-5 w-5" />
      </button>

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
            <div className="rounded-2xl bg-white p-1.5 shadow-2xl shadow-black/50 sm:p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt={`QR Code PIX ${churchName}`}
                className="h-64 w-64 rounded-xl sm:h-80 sm:w-80 md:h-96 md:w-96"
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

              <div
                style={telaoCardStyle}
                className="w-full rounded-2xl border p-5 space-y-2 backdrop-blur-sm"
              >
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
                  className="w-full overflow-hidden rounded-2xl border p-4 text-left backdrop-blur-sm"
                  style={{
                    ...telaoCardStyle,
                    borderLeftWidth: "5px",
                    borderLeftColor: "var(--theme-brand)",
                  }}
                >
                  <p className="whitespace-pre-line break-words text-base font-medium leading-relaxed text-zinc-100 sm:text-lg">
                    {trimmedAdditionalInfo}
                  </p>
                </div>
              )}

            </div>
          </div>
        )}
      </div>
    </div>
  );
}
