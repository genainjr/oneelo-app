import QRCode from 'qrcode';

export interface EventTicketExportData {
  organizationName: string;
  eventTitle: string;
  eventDateLabel: string;
  eventLocation?: string | null;
  participantName: string;
  confirmationCode: string;
  qrPayload: string;
  accentColor?: string | null;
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

  const width = 900;
  const height = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = data.accentColor || '#1e40af';

  // Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 240);

  // Card
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(48, 130, width - 96, height - 190, 28);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Organization & badge
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(data.organizationName, width / 2, 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  wrapCanvasText(ctx, data.eventTitle, width / 2, 210, width - 170, 42);

  // Date & Location
  ctx.fillStyle = '#475569';
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.eventDateLabel, width / 2, 305);
  if (data.eventLocation) {
    ctx.fillText(data.eventLocation, width / 2, 342);
  }

  // Divider
  ctx.strokeStyle = '#cbd5e1';
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(84, 385);
  ctx.lineTo(width - 84, 385);
  ctx.stroke();
  ctx.setLineDash([]);

  // Participant
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('PARTICIPANTE CONFIRMADO', width / 2, 435);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
  wrapCanvasText(ctx, data.participantName, width / 2, 482, width - 170, 38);

  // QR Code
  const qrDataUrl = await QRCode.toDataURL(data.qrPayload, {
    width: 380,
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

  ctx.drawImage(qrImg, (width - 380) / 2, 540, 380, 380);

  // Confirmation Code
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('CÓDIGO DE CONFIRMAÇÃO', width / 2, 970);

  ctx.fillStyle = accent;
  ctx.font = 'bold 46px monospace';
  ctx.fillText(formatConfirmationCode(data.confirmationCode), width / 2, 1028);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Apresente este QR Code ou código na recepção do evento',
    width / 2,
    1085,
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
