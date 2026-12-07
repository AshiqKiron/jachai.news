import { existsSync } from "node:fs";
import path from "node:path";

import { createCanvas, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";

import {
  STORY_SHARE_CARD_SIZE,
  type StoryShareCard,
  type StoryShareCardLine,
} from "@/lib/story-share-card";

const FONT_FAMILY = "Noto Sans Bengali";
const FONT_FILES = {
  regular: "NotoSansBengali-Regular.ttf",
  bold: "NotoSansBengali-Bold.ttf",
} as const;

const WIDTH = STORY_SHARE_CARD_SIZE.width;
const HEIGHT = STORY_SHARE_CARD_SIZE.height;
const PAD = 72;

function fontFile(name: string): string {
  const candidates = [
    path.join(process.cwd(), "assets/fonts", name),
    path.join(process.cwd(), "frontend/assets/fonts", name),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]!;
}

let fontsReady = false;

function ensureFonts(): void {
  if (fontsReady) return;
  const regular = fontFile(FONT_FILES.regular);
  const bold = fontFile(FONT_FILES.bold);
  if (!existsSync(regular) || !existsSync(bold)) {
    throw new Error("Noto Sans Bengali fonts are missing");
  }
  GlobalFonts.registerFromPath(regular, FONT_FAMILY);
  GlobalFonts.registerFromPath(bold, FONT_FAMILY);
  fontsReady = true;
}

function setFont(ctx: SKRSContext2D, weight: 400 | 700, size: number): void {
  ctx.font = `${weight} ${size}px "${FONT_FAMILY}"`;
}

function countFontSize(text: string): number {
  if (text.length > 72) return 36;
  if (text.length > 42) return 44;
  return 60;
}

function walkbackFontSize(text: string): number {
  if (text.length > 140) return 34;
  if (text.length > 90) return 40;
  return 48;
}

type Wrapped = {
  lines: string[];
  size: number;
  lineHeight: number;
};

function wrapLines(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\n+/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      const trial = current ? `${current} ${word}` : word;
      if (ctx.measureText(trial).width <= maxWidth) {
        current = trial;
        continue;
      }
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
        continue;
      }
      current = pushGraphemes(ctx, word, maxWidth, lines);
    }
    if (current) lines.push(current);
  }
  return lines;
}

function pushGraphemes(
  ctx: SKRSContext2D,
  word: string,
  maxWidth: number,
  lines: string[],
): string {
  const parts = [...new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(word)].map(
    (part) => part.segment,
  );
  let current = "";
  for (const part of parts) {
    const trial = current + part;
    if (current && ctx.measureText(trial).width > maxWidth) {
      lines.push(current);
      current = part;
    } else {
      current = trial;
    }
  }
  return current;
}

function layoutBlock(
  ctx: SKRSContext2D,
  text: string,
  weight: 400 | 700,
  preferred: number,
  minimum: number,
  maxWidth: number,
  maxHeight: number,
): Wrapped {
  const trimmed = text.trim();
  if (!trimmed) return { lines: [], size: preferred, lineHeight: Math.round(preferred * 1.5) };
  let size = preferred;
  while (size > minimum) {
    setFont(ctx, weight, size);
    const lines = wrapLines(ctx, trimmed, maxWidth);
    const lineHeight = Math.round(size * 1.5);
    if (lines.length * lineHeight <= maxHeight) return { lines, size, lineHeight };
    size -= 2;
  }
  setFont(ctx, weight, minimum);
  return {
    lines: wrapLines(ctx, trimmed, maxWidth),
    size: minimum,
    lineHeight: Math.round(minimum * 1.5),
  };
}

function fillLines(
  ctx: SKRSContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
  color: string,
): number {
  ctx.fillStyle = color;
  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function paintBackground(ctx: SKRSContext2D): void {
  const angle = (160 * Math.PI) / 180;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const length = Math.abs(WIDTH * dx) + Math.abs(HEIGHT * dy);
  const gradient = ctx.createLinearGradient(
    (WIDTH - dx * length) / 2,
    (HEIGHT - dy * length) / 2,
    (WIDTH + dx * length) / 2,
    (HEIGHT + dy * length) / 2,
  );
  gradient.addColorStop(0, "#020617");
  gradient.addColorStop(0.52, "#0f172a");
  gradient.addColorStop(1, "#1e3a5f");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function paintAccent(ctx: SKRSContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(PAD, PAD, 132, 8, 4);
  ctx.fill();
}

function paintFooter(ctx: SKRSContext2D): number {
  const y = HEIGHT - PAD - 24;
  setFont(ctx, 400, 24);
  ctx.fillStyle = "#64748b";
  ctx.fillText("khatinews.com", PAD, y);
  return y;
}

function paintMark(ctx: SKRSContext2D): void {
  const blockHeight = 68 + 22 + 32 + 14 + 36;
  let y = (HEIGHT - blockHeight) / 2;
  setFont(ctx, 700, 68);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("khatinews.com", PAD, y);
  y += 68 + 22;
  setFont(ctx, 400, 32);
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Ground News for Bangladesh", PAD, y);
  y += 32 + 14;
  setFont(ctx, 400, 36);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("বহু মুখের এক খবর", PAD, y);
}

function paintWalkback(ctx: SKRSContext2D, card: StoryShareCard): void {
  const maxWidth = WIDTH - PAD * 2;
  let y = PAD + 8 + 36;
  setFont(ctx, 700, 26);
  ctx.fillStyle = card.accent;
  ctx.fillText(card.kickerBn, PAD, y);
  y += 26 + 40;

  const footerY = paintFooter(ctx);
  const outlet = card.lines[0]?.meta?.trim() ?? "";
  const outletBlock = outlet ? 56 : 0;
  const fitted = layoutBlock(
    ctx,
    card.countBn,
    700,
    walkbackFontSize(card.countBn),
    28,
    maxWidth,
    Math.max(80, footerY - 36 - outletBlock - y),
  );
  setFont(ctx, 700, fitted.size);
  y = fillLines(ctx, fitted.lines, PAD, y, fitted.lineHeight, "#f8fafc");
  if (outlet) {
    y += 28;
    const meta = layoutBlock(ctx, outlet, 400, 24, 18, maxWidth, 72);
    setFont(ctx, 400, meta.size);
    fillLines(ctx, meta.lines, PAD, y, meta.lineHeight, "#94a3b8");
  }
}

function paintQuotes(
  ctx: SKRSContext2D,
  lines: StoryShareCardLine[],
  lineStyle: StoryShareCard["lineStyle"],
  y: number,
  maxWidth: number,
  footerY: number,
): void {
  y += 28;
  ctx.strokeStyle = "rgba(148,163,184,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(WIDTH - PAD, y);
  ctx.stroke();
  y += 28;

  for (const line of lines) {
    if (y > footerY - 48) break;
    const label = lineStyle === "quotes" ? `\u201C${line.text}\u201D` : line.text;
    const fitted = layoutBlock(
      ctx,
      label,
      700,
      lineStyle === "quotes" ? 30 : 28,
      20,
      maxWidth,
      Math.max(48, footerY - y - 16),
    );
    setFont(ctx, 700, fitted.size);
    y = fillLines(ctx, fitted.lines, PAD, y, fitted.lineHeight, "#f8fafc");
    if (line.meta) {
      y += 6;
      const meta = layoutBlock(ctx, line.meta, 400, 22, 16, maxWidth, Math.max(32, footerY - y - 8));
      setFont(ctx, 400, meta.size);
      y = fillLines(ctx, meta.lines, PAD, y, meta.lineHeight, "#94a3b8");
    }
    y += 22;
  }
}

function paintReveal(ctx: SKRSContext2D, card: StoryShareCard): void {
  const maxWidth = WIDTH - PAD * 2;
  const stacked = card.lines.length > 0;
  const footerY = paintFooter(ctx);
  let y = PAD + 8 + (stacked ? 36 : 120);

  setFont(ctx, 700, 28);
  ctx.fillStyle = card.accent;
  ctx.fillText(card.kickerBn, PAD, y);
  y += 28 + 8;
  setFont(ctx, 400, 22);
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(card.kickerEn, PAD, y);
  y += 22 + (stacked ? 32 : 36);

  if (card.countEn) {
    const size = countFontSize(card.countEn);
    const fitted = layoutBlock(ctx, card.countEn, 700, size, 28, maxWidth, stacked ? 180 : 240);
    setFont(ctx, 700, fitted.size);
    y = fillLines(ctx, fitted.lines, PAD, y, Math.round(fitted.size * 1.25), "#f8fafc");
    y += 18;
  }

  if (card.countBn) {
    const fitted = layoutBlock(
      ctx,
      card.countBn,
      400,
      32,
      22,
      maxWidth,
      Math.max(64, footerY - y - (stacked ? 180 : 36)),
    );
    setFont(ctx, 400, fitted.size);
    y = fillLines(ctx, fitted.lines, PAD, y, fitted.lineHeight, "#cbd5e1");
  }

  if (stacked) paintQuotes(ctx, card.lines, card.lineStyle, y, maxWidth, footerY);
}

function paintCard(ctx: SKRSContext2D, card: StoryShareCard): void {
  paintBackground(ctx);
  paintAccent(ctx, card.accent);
  if (card.kind === "mark") paintMark(ctx);
  else if (card.kind === "walkback") paintWalkback(ctx, card);
  else paintReveal(ctx, card);
}

/** Square PNG. Skia shapes Bangla conjuncts; Satori leaves them broken. */
export async function renderStoryShareCard(card: StoryShareCard): Promise<Response> {
  ensureFonts();
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  paintCard(ctx, card);
  const png = await canvas.encode("png");
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
