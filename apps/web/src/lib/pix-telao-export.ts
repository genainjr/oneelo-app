import QRCode from "qrcode";
import { downloadFile } from "@/hooks/use-document-share";

export interface PixTelaoExportData {
  churchName: string;
  churchLogoUrl?: string | null;
  churchSlug?: string | null;
  brCode: string;
  pixKeyTypeLabel: string;
  formattedKey: string;
  merchantName: string;
  merchantCity: string;
  additionalInfo?: string;
}

function loadCorsImage(src: string, timeoutMs = 2500): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => {
      reject(new Error("Image load timeout"));
    }, timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = (err) => {
      window.clearTimeout(timer);
      reject(err);
    };
    img.src = src;
  });
}

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const paragraphs = normalized.split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }

      if (ctx.measureText(word).width <= maxWidth) {
        currentLine = word;
        continue;
      }

      // Break very long single tokens (e.g. URLs, EVP keys) cleanly
      let chunk = "";
      for (const char of word) {
        const nextChunk = chunk + char;
        if (ctx.measureText(nextChunk).width > maxWidth && chunk) {
          lines.push(chunk);
          chunk = char;
        } else {
          chunk = nextChunk;
        }
      }
      currentLine = chunk;
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseColorToRgb(color: string, fallback: RgbColor = { r: 29, g: 78, b: 216 }): RgbColor {
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
      };
    }
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  }

  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
  if (rgbMatch) {
    return {
      r: Math.min(255, Math.max(0, Number(rgbMatch[1]))),
      g: Math.min(255, Math.max(0, Number(rgbMatch[2]))),
      b: Math.min(255, Math.max(0, Number(rgbMatch[3]))),
    };
  }

  return fallback;
}

function mixRgb(a: RgbColor, b: RgbColor, weightA: number, alpha = 1): string {
  const r = Math.round(a.r * weightA + b.r * (1 - weightA));
  const g = Math.round(a.g * weightA + b.g * (1 - weightA));
  const bl = Math.round(a.b * weightA + b.b * (1 - weightA));
  return alpha < 1 ? `rgba(${r}, ${g}, ${bl}, ${alpha})` : `rgb(${r}, ${g}, ${bl})`;
}

function resolveTelaoThemeColors(): {
  brandColor: string;
  brandRgb: RgbColor;
  brandForeground: string;
  fontFamily: string;
} {
  const rootStyles = window.getComputedStyle(document.documentElement);
  const bodyStyles = window.getComputedStyle(document.body);
  const brandColor = rootStyles.getPropertyValue("--theme-brand").trim() || "#1d4ed8";
  const brandForeground =
    rootStyles.getPropertyValue("--theme-brand-foreground").trim() || "#ffffff";
  const fontFamily =
    bodyStyles.fontFamily || "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";

  return {
    brandColor,
    brandRgb: parseColorToRgb(brandColor),
    brandForeground,
    fontFamily,
  };
}

function drawCoverRoundedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  radius: number,
) {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) return;

  const scale = Math.max(size / naturalW, size / naturalH);
  const drawW = naturalW * scale;
  const drawH = naturalH * scale;
  const drawX = x + (size - drawW) / 2;
  const drawY = y + (size - drawH) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();

  ctx.strokeStyle = "#3f3f46";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.stroke();
}

export async function renderPixTelaoPngCanvas(
  data: PixTelaoExportData,
): Promise<HTMLCanvasElement | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const { brandColor, brandRgb, brandForeground, fontFamily } = resolveTelaoThemeColors();
  const monoFont = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

  const darkBase: RgbColor = { r: 9, g: 9, b: 11 };
  const whiteBase: RgbColor = { r: 255, g: 255, b: 255 };
  const telaoBg = mixRgb(brandRgb, darkBase, 0.22);
  const cardBg = mixRgb(brandRgb, darkBase, 0.14, 0.9);
  const cardBorder = mixRgb(brandRgb, { r: 42, g: 42, b: 48 }, 0.36);

  const width = 1920;
  const minHeight = 1080;

  // Measure layout using a temporary 2D context before finalizing canvas height
  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) return null;

  let logoImg: HTMLImageElement | null = null;
  if (data.churchLogoUrl) {
    try {
      logoImg = await loadCorsImage(data.churchLogoUrl);
    } catch {
      logoImg = null;
    }
  }

  const qrSize = 660;
  const qrCardPad = 14;
  const qrCardSize = qrSize + qrCardPad * 2; // 688
  const columnGap = 96;
  const rightColW = 796;
  const contentW = qrCardSize + columnGap + rightColW; // 1580
  const startX = (width - contentW) / 2; // 170
  const rightX = startX + qrCardSize + columnGap;

  // Pre-measure right column blocks
  const logoSize = logoImg ? 96 : 0;
  const logoGap = logoImg ? 28 : 0;

  const badgeH = 44;
  const badgeGap = 24;

  mCtx.font = `800 54px ${fontFamily}`;
  const churchLines = wrapCanvasText(mCtx, data.churchName || "Igreja", rightColW).slice(0, 3);
  const churchLineHeight = 64;
  const churchH = Math.max(churchLines.length, 1) * churchLineHeight;
  const churchGap = 20;

  mCtx.font = `400 26px ${fontFamily}`;
  const subtitleText =
    "Aponte a câmera do aplicativo do seu banco para o QR Code ao lado ou utilize a chave abaixo:";
  const subtitleLines = wrapCanvasText(mCtx, subtitleText, rightColW);
  const subtitleLineHeight = 36;
  const subtitleH = subtitleLines.length * subtitleLineHeight;
  const subtitleGap = 32;

  const keyBoxPadX = 32;
  const keyBoxPadY = 28;
  const keyInnerW = rightColW - keyBoxPadX * 2;

  // Auto-fit key font size if needed, then wrap if still wider
  let keyFontSize = 34;
  mCtx.font = `700 ${keyFontSize}px ${monoFont}`;
  if (mCtx.measureText(data.formattedKey).width > keyInnerW) {
    keyFontSize = 28;
    mCtx.font = `700 ${keyFontSize}px ${monoFont}`;
  }
  const keyLines = wrapCanvasText(mCtx, data.formattedKey, keyInnerW);
  const keyLineHeight = Math.round(keyFontSize * 1.3);

  mCtx.font = `400 20px ${fontFamily}`;
  const merchantText = `Recebedor: ${data.merchantName} · ${data.merchantCity}`;
  const merchantLines = wrapCanvasText(mCtx, merchantText, keyInnerW);
  const merchantLineHeight = 28;

  const keyBoxH =
    keyBoxPadY +
    24 + // "CHAVE ..."
    12 +
    keyLines.length * keyLineHeight +
    14 +
    merchantLines.length * merchantLineHeight +
    keyBoxPadY;

  const trimmedAdditional = (data.additionalInfo || "").trim();
  let additionalLines: string[] = [];
  let additionalBoxH = 0;
  const additionalGap = trimmedAdditional ? 24 : 0;
  const additionalPadX = 32;
  const additionalPadY = 24;
  const additionalLineHeight = 36;

  if (trimmedAdditional) {
    mCtx.font = `500 25px ${fontFamily}`;
    additionalLines = wrapCanvasText(
      mCtx,
      trimmedAdditional,
      rightColW - additionalPadX * 2 - 8,
    );
    additionalBoxH =
      additionalPadY * 2 + Math.max(additionalLines.length, 1) * additionalLineHeight;
  }

  const rightTotalH =
    logoSize +
    logoGap +
    badgeH +
    badgeGap +
    churchH +
    churchGap +
    subtitleH +
    subtitleGap +
    keyBoxH +
    additionalGap +
    additionalBoxH;

  const maxBlockH = Math.max(qrCardSize, rightTotalH);
  const height = Math.max(minHeight, maxBlockH + 160);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Tenant-themed high-contrast Telão background (matches pix-telao-modal.tsx)
  ctx.fillStyle = telaoBg;
  ctx.fillRect(0, 0, width, height);

  const glowLeft = ctx.createRadialGradient(
    width * 0.24,
    height * 0.45,
    0,
    width * 0.24,
    height * 0.45,
    width * 0.52,
  );
  glowLeft.addColorStop(0, mixRgb(brandRgb, whiteBase, 0.92, 0.34));
  glowLeft.addColorStop(1, `rgba(${brandRgb.r}, ${brandRgb.g}, ${brandRgb.b}, 0)`);
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, width, height);

  const glowRight = ctx.createRadialGradient(
    width * 0.84,
    height * 0.85,
    0,
    width * 0.84,
    height * 0.85,
    width * 0.45,
  );
  glowRight.addColorStop(0, `rgba(${brandRgb.r}, ${brandRgb.g}, ${brandRgb.b}, 0.22)`);
  glowRight.addColorStop(1, `rgba(${brandRgb.r}, ${brandRgb.g}, ${brandRgb.b}, 0)`);
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, width, height);

  // Left column: White QR Code card with minimal quiet-zone border centered vertically
  const qrCardY = (height - qrCardSize) / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(startX, qrCardY, qrCardSize, qrCardSize, 24);
  ctx.fill();
  ctx.restore();

  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, data.brCode, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#09090b", light: "#ffffff" },
  });
  ctx.drawImage(qrCanvas, startX + qrCardPad, qrCardY + qrCardPad, qrSize, qrSize);

  // Right column: vertically centered
  let cursorY = (height - rightTotalH) / 2;

  if (logoImg) {
    drawCoverRoundedImage(ctx, logoImg, rightX, cursorY, logoSize, 24);
    cursorY += logoSize + logoGap;
  }

  // Badge: Dízimos e Ofertas · PIX (using tenant theme brand colors)
  const badgeText = "DÍZIMOS E OFERTAS · PIX";
  ctx.font = `700 18px ${fontFamily}`;
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = Math.ceil(badgeTextW + 40);
  ctx.fillStyle = brandColor;
  ctx.beginPath();
  ctx.roundRect(rightX, cursorY, badgeW, badgeH, badgeH / 2);
  ctx.fill();

  ctx.fillStyle = brandForeground;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, rightX + 20, cursorY + badgeH / 2 + 1);
  cursorY += badgeH + badgeGap;

  // Church name
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 54px ${fontFamily}`;
  ctx.textBaseline = "top";
  for (const line of churchLines) {
    ctx.fillText(line, rightX, cursorY);
    cursorY += churchLineHeight;
  }
  cursorY += churchGap;

  // Subtitle
  ctx.fillStyle = "#d4d4d8";
  ctx.font = `400 26px ${fontFamily}`;
  for (const line of subtitleLines) {
    ctx.fillText(line, rightX, cursorY);
    cursorY += subtitleLineHeight;
  }
  cursorY += subtitleGap;

  // PIX Key card (matches tenant-themed card in pix-telao-modal.tsx)
  ctx.fillStyle = cardBg;
  ctx.beginPath();
  ctx.roundRect(rightX, cursorY, rightColW, keyBoxH, 24);
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  let boxY = cursorY + keyBoxPadY;
  ctx.fillStyle = "#a1a1aa";
  ctx.font = `600 18px ${fontFamily}`;
  ctx.fillText(`CHAVE ${data.pixKeyTypeLabel.toUpperCase()}`, rightX + keyBoxPadX, boxY);
  boxY += 36;

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${keyFontSize}px ${monoFont}`;
  for (const line of keyLines) {
    ctx.fillText(line, rightX + keyBoxPadX, boxY);
    boxY += keyLineHeight;
  }
  boxY += 14;

  ctx.fillStyle = "#a1a1aa";
  ctx.font = `400 20px ${fontFamily}`;
  for (const line of merchantLines) {
    ctx.fillText(line, rightX + keyBoxPadX, boxY);
    boxY += merchantLineHeight;
  }

  cursorY += keyBoxH;

  // Additional info callout (only when filled)
  if (trimmedAdditional && additionalLines.length > 0) {
    cursorY += additionalGap;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rightX, cursorY, rightColW, additionalBoxH, 24);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.clip();

    // Left tenant-brand accent stripe
    ctx.fillStyle = brandColor;
    ctx.fillRect(rightX, cursorY, 8, additionalBoxH);
    ctx.restore();

    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rightX, cursorY, rightColW, additionalBoxH, 24);
    ctx.stroke();

    ctx.fillStyle = "#f4f4f5";
    ctx.font = `500 25px ${fontFamily}`;
    let addY = cursorY + additionalPadY;
    for (const line of additionalLines) {
      if (line) {
        ctx.fillText(line, rightX + additionalPadX + 4, addY);
      }
      addY += additionalLineHeight;
    }
  }

  return canvas;
}

export async function renderPixTelaoPngBlob(
  data: PixTelaoExportData,
): Promise<Blob | null> {
  const canvas = await renderPixTelaoPngCanvas(data);
  if (!canvas) return null;

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

export async function downloadPixTelaoPng(data: PixTelaoExportData): Promise<boolean> {
  const blob = await renderPixTelaoPngBlob(data);
  if (!blob) return false;

  downloadFile(blob, `pix-qrcode-${data.churchSlug || "igreja"}.png`);
  return true;
}
