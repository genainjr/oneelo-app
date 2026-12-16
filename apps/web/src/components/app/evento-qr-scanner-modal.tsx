'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import jsQR from 'jsqr';
import { AlertTriangle, Camera, CheckCircle2, QrCode, RefreshCw } from 'lucide-react';
import { ModalShell } from '@/components/app/modal-shell';
import { InputField } from '@/components/app/form-field';
import { HttpError } from '@/lib/api';

interface CheckinOutcome {
  type: 'success' | 'warning' | 'error';
  message: string;
}

interface EventoQrScannerModalProps {
  open: boolean;
  onClose: () => void;
  eventoTitulo: string;
  onCheckin: (payload: {
    codigoConfirmacao?: string;
    qrPayload?: string;
  }) => Promise<{
    alreadyCheckedIn: boolean;
    checkedInAt: string;
    message: string;
    inscricao: { nome: string; codigoConfirmacao: string };
  }>;
}

export function EventoQrScannerModal({
  open,
  onClose,
  eventoTitulo,
  onCheckin,
}: EventoQrScannerModalProps) {
  const t = useTranslations('eventRegistrations');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ value: string; timestamp: number }>({
    value: '',
    timestamp: 0,
  });
  const processingRef = useRef(false);

  const [manualCode, setManualCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [outcome, setOutcome] = useState<CheckinOutcome | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const submitPayload = useCallback(
    async (payload: { codigoConfirmacao?: string; qrPayload?: string }) => {
      if (processingRef.current) return;
      processingRef.current = true;
      setSubmitting(true);
      try {
        const res = await onCheckin(payload);
        const timeStr = res.checkedInAt
          ? new Date(res.checkedInAt).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '--:--';
        if (res.alreadyCheckedIn) {
          setOutcome({
            type: 'warning',
            message: t('scannerAlreadyCheckedIn', {
              name: res.inscricao.nome,
              time: timeStr,
            }),
          });
        } else {
          setOutcome({
            type: 'success',
            message: t('scannerSuccess', { name: res.inscricao.nome }),
          });
          setManualCode('');
        }
      } catch (err) {
        setOutcome({
          type: 'error',
          message:
            err instanceof HttpError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Não foi possível validar o ingresso.',
        });
      } finally {
        setSubmitting(false);
        processingRef.current = false;
      }
    },
    [onCheckin, t],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        'Câmera indisponível neste navegador. Use o código manual abaixo.',
      );
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError(
        'Não foi possível acessar a câmera. Verifique as permissões ou digite o código abaixo.',
      );
      setCameraActive(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setOutcome(null);
      void startCamera();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [open, startCamera]);

  useEffect(() => {
    if (!open || !cameraActive) return;

    let rafId = 0;
    const scanFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        video &&
        canvas &&
        video.readyState === video.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (code?.data) {
            const now = Date.now();
            const isSameRecent =
              lastScannedRef.current.value === code.data &&
              now - lastScannedRef.current.timestamp < 3000;
            if (!isSameRecent && !processingRef.current) {
              lastScannedRef.current = { value: code.data, timestamp: now };
              void submitPayload({ qrPayload: code.data });
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(scanFrame);
    };

    rafId = window.requestAnimationFrame(scanFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open, cameraActive, submitPayload]);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    await submitPayload({ codigoConfirmacao: clean });
  }

  return (
    <ModalShell
      isOpen={open}
      onClose={onClose}
      title={t('scannerTitle')}
      description={eventoTitulo}
      size="md"
      bodyClassName="p-4 sm:p-6"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Fechar
        </button>
      }
    >
      <div className="space-y-4">
        {outcome ? (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
              outcome.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : outcome.type === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {outcome.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">{outcome.message}</span>
          </div>
        ) : null}

        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-56 w-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />
          {!cameraActive ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 p-4 text-center text-white">
              <Camera className="mb-2 h-8 w-8 text-slate-300" />
              <p className="text-xs text-slate-200">
                {cameraError || 'Iniciando câmera...'}
              </p>
              <button
                type="button"
                onClick={() => void startCamera()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tentar câmera novamente
              </button>
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-36 w-36 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          )}
        </div>

        <form onSubmit={handleManualSubmit} className="space-y-2 border-t border-slate-100 pt-3">
          <InputField
            label={t('scannerManualLabel')}
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value.toUpperCase())}
            placeholder="EVT-1234"
          />
          <button
            type="submit"
            disabled={submitting || !manualCode.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground shadow-sm hover:bg-brand-hover disabled:opacity-50"
          >
            <QrCode className="h-4 w-4 shrink-0" />
            {submitting ? 'Validando...' : t('scannerManualAction')}
          </button>
        </form>
      </div>
    </ModalShell>
  );
}
