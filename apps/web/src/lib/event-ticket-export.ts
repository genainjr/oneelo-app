import QRCode from 'qrcode';

export interface EventTicketExportData {
  organizationName: string;
  organizationLogoUrl?: string | null;
  eventTitle: string;
  eventDateLabel: string;
  eventLocation?: string | null;
  participantName: string;
  confirmationCode: string;
  qrPayload: string;
  accentColor?: string | null;
  showQrCode?: boolean;
}

export function formatConfirmationCode(raw?: string | null): string {
  const clean = (raw || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean.startsWith('EVT-')) return clean;
  return clean.length <= 6 ? `EVT-${clean}` : clean;
}

export function buildEventCheckinQrPayload(params: {
  eventoId: string;
  codigoConfirmacao: string;
  ticketToken?: string;
  publicTicketUrl?: string;
}): string {
  if (params.publicTicketUrl) {
    return params.publicTicketUrl;
  }
  return `oneelo:checkin:${params.eventoId}:${params.codigoConfirmacao}`;
}

async function renderEventTicketCanvas(
  data: EventTicketExportData,
): Promise<HTMLCanvasElement | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const fontFamily =
    window.getComputedStyle(document.body).fontFamily ||
    'system-ui, -apple-system, sans-serif';

  const showQrCode = data.showQrCode !== false;
  const width = 900;
  const height = showQrCode ? 1060 : 660;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = data.accentColor || '#1e40af';

  // Clean white background (matches on-screen card and prints cleanly)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Card
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(48, 36, width - 96, height - 72, 28);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';

  // Status pill ("Inscrição confirmada") — exact Lucide CheckCircle2 + symmetric padding
  const pillLabel = 'Inscrição confirmada';
  ctx.font = `600 16px ${fontFamily}`;
  const pillIconSize = 18;
  const pillGap = 8;
  const pillPadX = 18;
  const pillTextW = ctx.measureText(pillLabel).width;
  const pillW = Math.ceil(pillPadX + pillIconSize + pillGap + pillTextW + pillPadX);
  const pillH = 38;
  const pillX = (width - pillW) / 2;
  const pillY = 78;

  ctx.fillStyle = '#dbeafe';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();

  drawLucideIcon(
    ctx,
    'check-circle',
    pillX + pillPadX,
    pillY + (pillH - pillIconSize) / 2,
    pillIconSize,
    '#1e40af',
  );

  ctx.fillStyle = '#1e40af';
  ctx.textAlign = 'left';
  ctx.fillText(
    pillLabel,
    pillX + pillPadX + pillIconSize + pillGap,
    pillY + pillH / 2 + 5.5,
  );
  ctx.textAlign = 'center';

  // Tenant logo + uppercase organization name
  const orgUpper = data.organizationName.toUpperCase();
  ctx.font = `600 18px ${fontFamily}`;
  let drewLogo = false;
  if (data.organizationLogoUrl) {
    try {
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('timeout')), 2500);
        logoImg.onload = () => {
          window.clearTimeout(timer);
          resolve();
        };
        logoImg.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('error'));
        };
        logoImg.src = data.organizationLogoUrl!;
      });

      const logoSize = 30;
      const textWidth = Math.min(ctx.measureText(orgUpper).width, width - 220);
      const totalWidth = logoSize + 10 + textWidth;
      const startX = (width - totalWidth) / 2;
      const logoY = 136;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, logoY, logoSize, logoSize, 8);
      ctx.clip();
      ctx.drawImage(logoImg, startX, logoY, logoSize, logoSize);
      ctx.restore();

      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'left';
      ctx.fillText(orgUpper, startX + logoSize + 10, logoY + logoSize / 2 + 6, width - 220);
      ctx.textAlign = 'center';
      drewLogo = true;
    } catch {
      drewLogo = false;
    }
  }

  if (!drewLogo) {
    ctx.fillStyle = '#64748b';
    ctx.fillText(orgUpper, width / 2, 156, width - 160);
  }

  // Event title
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold 38px ${fontFamily}`;
  wrapCanvasText(ctx, data.eventTitle, width / 2, 214, width - 170, 44);

  // Participant name
  ctx.fillStyle = '#1e293b';
  ctx.font = `600 28px ${fontFamily}`;
  wrapCanvasText(ctx, data.participantName, width / 2, 266, width - 170, 34);

  // Date & Location with exact Lucide vector icons
  ctx.fillStyle = '#64748b';
  ctx.font = `21px ${fontFamily}`;
  drawIconWithCenteredText(ctx, 'calendar', data.eventDateLabel, width / 2, 316, width - 160);
  if (data.eventLocation) {
    drawIconWithCenteredText(ctx, 'pin', data.eventLocation, width / 2, 352, width - 160);
  }

  if (showQrCode) {
    // QR Code inside bordered rounded container (matches on-screen card)
    const qrDataUrl = await QRCode.toDataURL(data.qrPayload, {
      width: 360,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });

    const qrImg = new Image();
    await new Promise<void>((resolve, reject) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => reject(new Error('Falha ao renderizar QR Code.'));
      qrImg.src = qrDataUrl;
    });

    const qrBoxSize = 392;
    const qrBoxX = (width - qrBoxSize) / 2;
    const qrBoxY = 396;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.drawImage(qrImg, (width - 360) / 2, qrBoxY + 16, 360, 360);
  }

  const codeLabelY = showQrCode ? 850 : 445;
  const codeValueY = showQrCode ? 912 : 507;
  const footerY = showQrCode ? 972 : 572;

  // Confirmation Code
  ctx.fillStyle = '#64748b';
  ctx.font = `600 17px ${fontFamily}`;
  ctx.fillText('CÓDIGO DO INGRESSO', width / 2, codeLabelY);

  ctx.fillStyle = accent;
  ctx.font = 'bold 52px monospace';
  ctx.fillText(formatConfirmationCode(data.confirmationCode), width / 2, codeValueY);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `18px ${fontFamily}`;
  ctx.fillText(
    showQrCode
      ? 'Apresente este QR Code ou código na recepção do evento'
      : 'Comprovante de inscrição confirmada',
    width / 2,
    footerY,
  );

  return canvas;
}

/**
 * Gera um cartão PNG do comprovante de inscrição direto no cliente via Canvas + QRCode,
 * evitando qualquer consumo de memória/Chromium no servidor.
 */
export async function downloadEventTicketPng(
  data: EventTicketExportData,
): Promise<void> {
  const canvas = await renderEventTicketCanvas(data);
  if (!canvas) return;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `ingresso-${formatConfirmationCode(data.confirmationCode).toLowerCase()}.png`;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Imprime / salva em PDF o comprovante usando exatamente a mesma renderização do PNG
 * dentro de um iframe isolado em formato A4 retrato.
 */
export async function printEventTicketPdf(
  data: EventTicketExportData,
): Promise<void> {
  const canvas = await renderEventTicketCanvas(data);
  if (!canvas) return;

  const dataUrl = canvas.toDataURL('image/png');
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  const code = formatConfirmationCode(data.confirmationCode);
  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Ingresso ${code}</title>
    <style>
      @page { size: A4 portrait; margin: 12mm; }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        display: flex;
        align-items: flex-start;
        justify-content: center;
      }
      img {
        width: 100%;
        max-width: 540px;
        height: auto;
        display: block;
        border-radius: 16px;
      }
    </style>
  </head>
  <body>
    <img id="ticket-img" src="${dataUrl}" alt="Ingresso ${code}" />
  </body>
</html>`);
  doc.close();

  const img = doc.getElementById('ticket-img') as HTMLImageElement | null;
  const triggerPrint = () => {
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2000);
    }, 100);
  };

  if (img && !img.complete) {
    img.onload = triggerPrint;
  } else {
    triggerPrint();
  }
}

function drawLucideIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'check-circle' | 'calendar' | 'pin',
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'check-circle') {
    ctx.beginPath();
    ctx.arc(12, 12, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.stroke(new Path2D('m9 12 2 2 4-4'));
  } else if (kind === 'calendar') {
    ctx.stroke(new Path2D('M8 2v4'));
    ctx.stroke(new Path2D('M16 2v4'));
    ctx.beginPath();
    ctx.roundRect(3, 4, 18, 18, 2);
    ctx.stroke();
    ctx.stroke(new Path2D('M3 10h18'));
    ctx.stroke(new Path2D('M8 14h.01'));
    ctx.stroke(new Path2D('M12 14h.01'));
    ctx.stroke(new Path2D('M16 14h.01'));
    ctx.stroke(new Path2D('M8 18h.01'));
    ctx.stroke(new Path2D('M12 18h.01'));
    ctx.stroke(new Path2D('M16 18h.01'));
  } else {
    ctx.stroke(
      new Path2D(
        'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0',
      ),
    );
    ctx.beginPath();
    ctx.arc(12, 10, 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawIconWithCenteredText(
  ctx: CanvasRenderingContext2D,
  kind: 'calendar' | 'pin',
  text: string,
  centerX: number,
  baselineY: number,
  maxWidth: number,
) {
  const iconSize = 18;
  const gap = 8;
  const textWidth = Math.min(ctx.measureText(text).width, maxWidth - iconSize - gap);
  const totalWidth = iconSize + gap + textWidth;
  const startX = centerX - totalWidth / 2;
  const topY = baselineY - 15;

  drawLucideIcon(ctx, kind, startX, topY, iconSize, '#64748b');

  ctx.textAlign = 'left';
  ctx.fillText(text, startX + iconSize + gap, baselineY, maxWidth - iconSize - gap);
  ctx.textAlign = 'center';
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
      lineCount += 1;
      if (lineCount >= 2) break;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
  }
}
