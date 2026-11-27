/**
 * 暗室・引き伸ばし機・印画・像・覆い・左右の域・縮小図。
 * 844×390 論理座標。Y は下向き。カメラは描画側だけが持つ。画像アセットは使わない。
 */

import * as constants from "../engine/constants.mjs";
import {
  drawFx,
  revealZoom,
  currentPrint,
  printsOf,
  heightOf,
  paperRect,
  midProbe,
  inSizeBand,
  CARD_R,
  PAPER_CX,
  PAPER_CY,
  SIZE_INNER,
} from "./fx.mjs";
import { drawMotionGuides } from "./hand-guides.mjs";

export const VIEW_W = constants.VIEW_W ?? 844;
export const VIEW_H = constants.VIEW_H ?? 390;

export const LEFT_X0 = constants.LEFT_X0 ?? 0;
export const LEFT_X1 = constants.LEFT_X1 ?? 400;
export const LEFT_Y0 = constants.LEFT_Y0 ?? 44;
export const LEFT_Y1 = constants.LEFT_Y1 ?? 390;

export const RIGHT_X0 = constants.RIGHT_X0 ?? 444;
export const RIGHT_X1 = constants.RIGHT_X1 ?? 844;
export const RIGHT_Y0 = constants.RIGHT_Y0 ?? 44;
export const RIGHT_Y1 = constants.RIGHT_Y1 ?? 390;
export const RIGHT_EDGE_SLACK = constants.RIGHT_EDGE_SLACK ?? 24;

export const GROOVE_CX = constants.GROOVE_CX ?? constants.HEIGHT_CX ?? 188;
export const GROOVE_W = constants.GROOVE_W ?? 56;
export const GROOVE_Y0 = constants.GROOVE_Y0 ?? 220;
export const GROOVE_Y1 = constants.GROOVE_Y1 ?? 380;
export const GROOVE_H = constants.GROOVE_H ?? Math.abs(GROOVE_Y1 - GROOVE_Y0);

export const BOARD_CX = constants.BOARD_CX ?? constants.PAD_CX ?? 656;
export const BOARD_CY = constants.BOARD_CY ?? constants.PAD_CY ?? 260;
export const BOARD_W = constants.BOARD_W ?? constants.PAD_W ?? 200;
export const BOARD_H = constants.BOARD_H ?? constants.PAD_H ?? 128;

export const MINIMAP = { x: 16, y: 48, w: 176, h: 104 };
export const THUMB_GUIDE_R = 22;

const WALL_A = "#140c0e";
const WALL_B = "#1a1012";
const SAFE_A = "#c24a32";
const SAFE_B = "#e06840";
const BENCH_A = "#2a1c18";
const BENCH_B = "#3a2a22";
const COL_A = "#5a5856";
const COL_B = "#3a3836";
const HEAD = "#8a8680";
const HOUSE = "#2e2c2c";
const RIM = "#d0b070";
const PAPER = "#f4e6cc";
const BRIGHT = "#f0d8a8";
const DARK = "#4a3020";
const MID = "#a87850";
const CARD_FACE = "#2c2018";
const CARD_EDGE = "#f0d0b0";
const FRAME = "#f2e0c0";
const INK = "#1c2430";
const HUD_BG = "#eef2f4";
const FONT = `"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif`;

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, Number(n) || 0));
}

function clamp01(n) {
  return clamp(n, 0, 1);
}

function rgba(hex, a) {
  const n = parseInt(String(hex || "#ffffff").replace("#", ""), 16);
  if (!Number.isFinite(n)) return `rgba(255, 255, 255, ${a})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function hexRgb(hex) {
  const n = parseInt(String(hex || "#000000").replace("#", ""), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function lerpHex(a, b, t) {
  const u = clamp01(t);
  const A = hexRgb(a);
  const B = hexRgb(b);
  const r = Math.round(A.r + (B.r - A.r) * u);
  const g = Math.round(A.g + (B.g - A.g) * u);
  const bl = Math.round(A.b + (B.b - A.b) * u);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function heightAtY(y) {
  return clamp01((GROOVE_Y1 - y) / GROOVE_H);
}

export function yAtHeight(height) {
  return GROOVE_Y1 - clamp01(height) * GROOVE_H;
}

export function boardRect() {
  return {
    x: BOARD_CX - BOARD_W / 2,
    y: BOARD_CY - BOARD_H / 2,
    w: BOARD_W,
    h: BOARD_H,
  };
}

export function boardToNorm(x, y) {
  const r = boardRect();
  return {
    x: clamp01((x - r.x) / r.w),
    y: clamp01((y - r.y) / r.h),
  };
}

export function normToBoard(nx, ny) {
  const r = boardRect();
  return { x: r.x + clamp01(nx) * r.w, y: r.y + clamp01(ny) * r.h };
}

export function syncCanvasSize(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cssW = Math.max(1, canvas.clientWidth || VIEW_W);
  const cssH = Math.max(1, canvas.clientHeight || VIEW_H);
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { cssW, cssH, dpr };
}

/**
 * 高さに合わせて 844×390 を伸ばし、幅が足りなければ contain する。
 * 余った部分は同じ壁色で埋める。
 */
export function makeView(cssW, cssH) {
  let scale = cssH / VIEW_H;
  if (VIEW_W * scale > cssW + 0.5) scale = cssW / VIEW_W;
  const drawW = VIEW_W * scale;
  const drawH = VIEW_H * scale;
  const ox = (cssW - drawW) / 2;
  const oy = (cssH - drawH) / 2;
  return {
    scale,
    ox,
    oy,
    drawW,
    drawH,
    cssW,
    cssH,
    sx(x) {
      return ox + x * scale;
    },
    sy(y) {
      return oy + y * scale;
    },
    px(wu) {
      return wu * scale;
    },
    worldX(cssX) {
      return (cssX - ox) / scale;
    },
    worldY(cssY) {
      return (cssY - oy) / scale;
    },
  };
}

/**
 * クライアント座標をキャンバス論理座標（0..844, 0..390, Y 下向き）へ。
 * @returns {{ x: number, y: number }}
 */
export function clientToLogical(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cssW = canvas.clientWidth || rect.width || VIEW_W;
  const cssH = canvas.clientHeight || rect.height || VIEW_H;
  const view = makeView(cssW, cssH);
  const cssX = ((clientX - rect.left) / (rect.width || 1)) * cssW;
  const cssY = ((clientY - rect.top) / (rect.height || 1)) * cssH;
  return { x: view.worldX(cssX), y: view.worldY(cssY) };
}

export function inLeftZone(x, y) {
  return x >= LEFT_X0 && x <= LEFT_X1 && y >= LEFT_Y0 && y <= LEFT_Y1;
}

export function inRightZone(x, y, slack = 0) {
  return (
    x >= RIGHT_X0 - slack &&
    x <= RIGHT_X1 + slack &&
    y >= RIGHT_Y0 - slack &&
    y <= RIGHT_Y1 + slack
  );
}

function negKind(state) {
  const neg = state?.params?.neg;
  if (neg === "soft" || neg === "柔らかい") return "soft";
  if (neg === "hard" || neg === "硬い") return "hard";
  return "normal";
}

function contrastOf(kind) {
  if (kind === "soft") return 0.72;
  if (kind === "hard") return 1.18;
  return 1;
}

function toneFromAccum(accum) {
  // フェーズ3: 見本の 1.0 を中間に置き、覆い焼き・焼き込みの差がはっきり見えるよう傾きを上げる。
  const t = clamp(0.5 + ((Number(accum) || 0) - 1) * 0.8, 0, 1);
  if (t < 0.5) return lerpHex(PAPER, MID, t / 0.5);
  return lerpHex(MID, DARK, (t - 0.5) / 0.5);
}

function mixToward(hex, target, amt) {
  return lerpHex(hex, target, clamp01(amt));
}

function displayPrint(state) {
  const cur = currentPrint(state);
  if (cur) return cur;
  const prints = printsOf(state);
  const next = prints.find((p) => p && (p.stage === "wait" || !p.stage));
  return next || prints[0] || null;
}

function regionsOf(print) {
  return Array.isArray(print?.regions) ? print.regions : [];
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, rr);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function fillWall(ctx, view) {
  const g = ctx.createLinearGradient(0, 0, 0, view.cssH);
  g.addColorStop(0, WALL_A);
  g.addColorStop(1, WALL_B);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.cssW, view.cssH);
}

function drawRoom(ctx, view, fx, reduced) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);

  // 奥の壁のわずかな段
  ctx.fillStyle = WALL_B;
  ctx.fillRect(sx(0), sy(0), px(VIEW_W), px(210));

  const glow = ctx.createRadialGradient(sx(710), sy(18), px(8), sx(640), sy(80), px(280));
  const flicker = reduced ? 1 : 1 + 0.04 * Math.sin((Number(fx?.clock) || 0) * 2.1);
  glow.addColorStop(0, rgba(SAFE_B, 0.42 * flicker));
  glow.addColorStop(0.35, rgba(SAFE_A, 0.16 * flicker));
  glow.addColorStop(1, rgba(SAFE_A, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(sx(400), sy(0), px(444), px(240));

  // 安全灯そのもの
  ctx.save();
  ctx.translate(sx(736), sy(22));
  ctx.fillStyle = "#3a2018";
  ctx.beginPath();
  ctx.ellipse(0, 0, px(14), px(8), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba(SAFE_B, 0.95);
  ctx.beginPath();
  ctx.ellipse(0, px(4), px(10), px(6), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBench(ctx, view) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const top = 196;
  const g = ctx.createLinearGradient(sx(0), sy(top), sx(0), sy(VIEW_H));
  g.addColorStop(0, BENCH_B);
  g.addColorStop(0.12, BENCH_A);
  g.addColorStop(1, "#1c1210");
  ctx.fillStyle = g;
  ctx.fillRect(sx(0), sy(top), px(VIEW_W), px(VIEW_H - top));
  ctx.fillStyle = rgba("#5a4030", 0.55);
  ctx.fillRect(sx(0), sy(top), px(VIEW_W), px(3));
}

function headY(height) {
  return 34 + (1 - clamp01(height)) * 44;
}

function drawEnlarger(ctx, view, state, fx, reduced) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const height = heightOf(state);
  const hy = headY(height);
  const colX = 308;
  const exposing = isExposing(state);
  const settle = Number(fx?.lampSettle) || 0;
  const flick = reduced || settle > 0.7 ? 1 : 0.82 + 0.18 * Math.sin((Number(fx?.lampPhase) || 0) * Math.PI * 2);

  // 柱
  const colG = ctx.createLinearGradient(sx(colX - 8), 0, sx(colX + 10), 0);
  colG.addColorStop(0, COL_B);
  colG.addColorStop(0.45, COL_A);
  colG.addColorStop(1, COL_B);
  ctx.fillStyle = colG;
  ctx.fillRect(sx(colX - 7), sy(28), px(16), px(176));
  ctx.fillStyle = "#2a2826";
  ctx.fillRect(sx(colX - 10), sy(200), px(22), px(10));

  // アーム
  ctx.fillStyle = COL_A;
  ctx.fillRect(sx(colX + 6), sy(hy + 8), px(PAPER_CX - colX - 28), px(8));

  // 蛇腹
  const lensY = hy + 36;
  ctx.fillStyle = "#2a2420";
  ctx.beginPath();
  ctx.moveTo(sx(PAPER_CX - 22), sy(hy + 22));
  ctx.lineTo(sx(PAPER_CX + 22), sy(hy + 22));
  ctx.lineTo(sx(PAPER_CX + 14), sy(lensY));
  ctx.lineTo(sx(PAPER_CX - 14), sy(lensY));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(RIM, 0.55);
  ctx.lineWidth = Math.max(1, px(1));
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const t = (i + 1) / 5;
    const y = hy + 22 + (lensY - (hy + 22)) * t;
    const w = 22 - 8 * t;
    ctx.moveTo(sx(PAPER_CX - w), sy(y));
    ctx.lineTo(sx(PAPER_CX + w), sy(y));
  }
  ctx.stroke();

  // 頭と灯室
  ctx.fillStyle = HEAD;
  roundRect(ctx, sx(PAPER_CX - 30), sy(hy), px(60), px(22), px(3));
  ctx.fill();
  ctx.fillStyle = HOUSE;
  roundRect(ctx, sx(PAPER_CX - 22), sy(hy - 14), px(44), px(16), px(2));
  ctx.fill();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = Math.max(1.4, px(1.6));
  ctx.stroke();

  // レンズ
  ctx.beginPath();
  ctx.ellipse(sx(PAPER_CX), sy(lensY + 3), px(11), px(6), 0, 0, Math.PI * 2);
  ctx.fillStyle = exposing ? rgba("#fff6c8", 0.55 + 0.35 * flick) : "#1a1816";
  ctx.fill();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = Math.max(1.6, px(1.8));
  ctx.stroke();

  // 露光の光錐。印画はあとから不透明に描くので、ここでは台まで。
  if (exposing) {
    const paper = paperRect(height);
    const strength = (0.55 + 0.45 * (1 - height)) * (0.55 + 0.45 * flick);
    const cone = ctx.createLinearGradient(sx(PAPER_CX), sy(lensY + 4), sx(PAPER_CX), sy(paper.y));
    cone.addColorStop(0, rgba("#fff1c0", 0.42 * strength));
    cone.addColorStop(1, rgba("#f0d8a8", 0.1 * strength));
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(sx(PAPER_CX - 12), sy(lensY + 6));
    ctx.lineTo(sx(PAPER_CX + 12), sy(lensY + 6));
    ctx.lineTo(sx(paper.x + paper.w + 6), sy(paper.y));
    ctx.lineTo(sx(paper.x - 6), sy(paper.y));
    ctx.closePath();
    ctx.fill();
  }
}

function isExposing(state) {
  if (state?.status !== "playing" || state?.phase !== "play") return false;
  const cur = currentPrint(state);
  return cur?.stage === "base" || cur?.stage === "tail";
}

function drawImageOnRect(ctx, view, rect, print, state, opts = {}) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const stage = print?.stage || "wait";
  const reveal = !!opts.reveal || state?.phase === "reveal";
  const developed = reveal || stage === "develop" || stage === "done";
  const exposing = stage === "base" || stage === "tail";
  const contrast = contrastOf(opts.neg || negKind(state));
  const height = opts.height ?? heightOf(state);
  const targetH = Number(print?.targetHeight);
  const blur = Number.isFinite(targetH) ? clamp((Math.abs(height - targetH) - SIZE_INNER) / 0.22, 0, 1) : 0;

  const x = sx(rect.x);
  const y = sy(rect.y);
  const w = px(rect.w);
  const h = px(rect.h);

  ctx.save();
  roundRect(ctx, x, y, w, h, px(2));
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, h);

  const midToneGuide = mixToward(PAPER, MID, 0.38 * contrast);
  if (!developed) {
    ctx.fillStyle = midToneGuide;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
  }

  const regions = regionsOf(print);

  function ellipseAt(nx, ny, nr, fill, stroke, sw, grow = 0) {
    const p = {
      x: rect.x + clamp01(nx) * rect.w,
      y: rect.y + clamp01(ny) * rect.h,
    };
    const rx = Math.max(6, (Number(nr) || 0.18) * rect.w * (1 + grow));
    const ry = Math.max(5, (Number(nr) || 0.18) * rect.h * (1 + grow));
    ctx.beginPath();
    ctx.ellipse(sx(p.x), sy(p.y), px(rx), px(ry), 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.4, px(sw || 1.8));
      ctx.stroke();
    }
  }

  if (!developed) {
    if (blur > 0.02) {
      for (const r of regions) {
        const fill = r?.kind === "burn" ? rgba(DARK, 0.28 * blur) : rgba(BRIGHT, 0.4 * blur);
        ellipseAt(r.cx, r.cy, r.r, fill, null, 0, 0.35 * blur);
      }
    }
    for (const r of regions) {
      const fill = r?.kind === "burn" ? mixToward(MID, DARK, contrast) : mixToward(PAPER, BRIGHT, 0.85 + 0.15 * contrast);
      const edge = r?.kind === "burn" ? rgba("#d0a070", 0.9) : rgba("#fff4d4", 0.95);
      ellipseAt(r.cx, r.cy, r.r, fill, edge, 2);
    }
  }

  if (exposing || developed) {
    const alpha = developed ? 0.96 : 0.42;
    ctx.globalAlpha = alpha;
    const midAccum = Number(print?.midAccum) || 0;
    ctx.fillStyle = toneFromAccum(midAccum);
    ctx.fillRect(x, y, w, h);
    for (const r of regions) {
      const acc = Number(r?.accum);
      const tone = Number.isFinite(acc) ? toneFromAccum(acc) : toneFromAccum(midAccum * (Number(r?.targetMul) || 1));
      ellipseAt(r.cx, r.cy, r.r, tone, null, 0, developed ? 0 : 0.04);
    }
    ctx.globalAlpha = 1;
  }

  // 見本の枠。薄くしない。現像後も残す。
  const mid = midProbe(print);
  ellipseAt(mid.cx, mid.cy, Math.max(0.16, mid.r || 0.16), null, FRAME, 2.1);
  for (const r of regions) {
    ellipseAt(r.cx, r.cy, r.r, null, FRAME, 2.2);
  }

  ctx.restore();

  // 紙の縁
  ctx.save();
  ctx.strokeStyle = rgba("#fff8e8", 0.95);
  ctx.lineWidth = Math.max(1.4, px(1.6));
  roundRect(ctx, x, y, w, h, px(2));
  ctx.stroke();
  ctx.strokeStyle = rgba("#3a2a20", 0.55);
  ctx.lineWidth = Math.max(1, px(1));
  roundRect(ctx, x - px(1), y - px(1), w + px(2), h + px(2), px(2));
  ctx.stroke();
  ctx.restore();
}

function drawCardOnRect(ctx, view, rect, state) {
  if (!state?.right?.cardOn) return;
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const cx = Number(state.right.cardX);
  const cy = Number(state.right.cardY);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
  const p = {
    x: rect.x + clamp01(cx) * rect.w,
    y: rect.y + clamp01(cy) * rect.h,
  };
  const rx = CARD_R * rect.w;
  const ry = CARD_R * rect.h;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(sx(p.x), sy(p.y), px(rx), px(ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(CARD_FACE, 0.88);
  ctx.fill();
  ctx.strokeStyle = CARD_EDGE;
  ctx.lineWidth = Math.max(2.2, px(2.4));
  ctx.stroke();
  ctx.restore();
}

function drawEaselAndPrint(ctx, view, state, fx, reduced) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const height = heightOf(state);
  const reveal = state?.status === "playing" && state?.phase === "reveal";

  if (reveal) {
    const prints = printsOf(state);
    const n = Math.max(1, prints.length);
    const cols = n <= 3 ? n : Math.ceil(n / 2);
    const rows = Math.ceil(n / cols);
    const cellW = 118;
    const cellH = 76;
    const gap = 8;
    const totalW = cols * cellW + (cols - 1) * gap;
    const totalH = rows * cellH + (rows - 1) * gap;
    const ox = PAPER_CX - totalW / 2;
    const oy = PAPER_CY - totalH / 2 + 8;
    ctx.fillStyle = rgba("#1c1412", 0.55);
    roundRect(ctx, sx(ox - 8), sy(oy - 8), px(totalW + 16), px(totalH + 16), px(4));
    ctx.fill();
    prints.forEach((p, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const rect = {
        x: ox + c * (cellW + gap),
        y: oy + r * (cellH + gap),
        w: cellW,
        h: cellH,
      };
      drawImageOnRect(ctx, view, rect, p, state, { reveal: true, height: Number(p?.targetHeight) ?? height });
    });
    return;
  }

  const paper = paperRect(height);
  // イーゼル
  ctx.fillStyle = "#2a221c";
  roundRect(ctx, sx(paper.x - 8), sy(paper.y - 8), px(paper.w + 16), px(paper.h + 18), px(3));
  ctx.fill();
  ctx.strokeStyle = rgba(RIM, 0.35);
  ctx.lineWidth = Math.max(1, px(1));
  ctx.stroke();

  const print = displayPrint(state);
  if (print) {
    drawImageOnRect(ctx, view, paper, print, state, { height });
  } else {
    ctx.fillStyle = PAPER;
    roundRect(ctx, sx(paper.x), sy(paper.y), px(paper.w), px(paper.h), px(2));
    ctx.fill();
  }
  drawCardOnRect(ctx, view, paper, state);

  if ((Number(fx?.ruinedFlash) || 0) > 0.05 && !reduced) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.35, (Number(fx.ruinedFlash) || 0) * 0.25);
    ctx.fillStyle = "#4a2018";
    roundRect(ctx, sx(paper.x), sy(paper.y), px(paper.w), px(paper.h), px(2));
    ctx.fill();
    ctx.restore();
  }
}

function drawGroove(ctx, view, state, fx) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const x0 = GROOVE_CX - GROOVE_W / 2;
  ctx.fillStyle = "#1c1a18";
  roundRect(ctx, sx(x0), sy(GROOVE_Y0 - 8), px(GROOVE_W), px(GROOVE_H + 16), px(8));
  ctx.fill();
  ctx.fillStyle = "#2e2c28";
  roundRect(ctx, sx(x0 + 10), sy(GROOVE_Y0), px(GROOVE_W - 20), px(GROOVE_H), px(5));
  ctx.fill();
  ctx.strokeStyle = rgba("#d8d0c4", 0.45);
  ctx.lineWidth = Math.max(1, px(1.2));
  ctx.stroke();

  const prints = printsOf(state);
  const cur = currentPrint(state);
  for (const p of prints) {
    const th = Number(p?.targetHeight);
    if (!Number.isFinite(th)) continue;
    const y = yAtHeight(th);
    const current = cur && p === cur;
    ctx.strokeStyle = current ? RIM : rgba(FRAME, 0.95);
    ctx.lineWidth = Math.max(current ? 3 : 2, px(current ? 3.2 : 2.2));
    ctx.beginPath();
    ctx.moveTo(sx(x0 + 4), sy(y));
    ctx.lineTo(sx(x0 + GROOVE_W - 4), sy(y));
    ctx.stroke();
  }

  const height = heightOf(state);
  const ky = yAtHeight(height);
  const inBand = cur ? inSizeBand(height, Number(cur.targetHeight)) : false;
  ctx.beginPath();
  ctx.ellipse(sx(GROOVE_CX), sy(ky), px(15), px(11), 0, 0, Math.PI * 2);
  ctx.fillStyle = inBand || (Number(fx?.lampSettle) || 0) > 0.7 ? "#c8c0b4" : HEAD;
  ctx.fill();
  ctx.strokeStyle = inBand ? RIM : rgba("#f0e6d4", 0.85);
  ctx.lineWidth = Math.max(2, px(2.2));
  ctx.stroke();
}

function drawBoard(ctx, view, state) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const r = boardRect();
  ctx.fillStyle = "#241c18";
  roundRect(ctx, sx(r.x - 8), sy(r.y - 8), px(r.w + 16), px(r.h + 16), px(6));
  ctx.fill();
  ctx.strokeStyle = rgba(FRAME, 0.7);
  ctx.lineWidth = Math.max(1.4, px(1.6));
  ctx.stroke();

  const print = displayPrint(state);
  if (print) {
    drawImageOnRect(ctx, view, r, print, state, { height: heightOf(state) });
  } else {
    ctx.fillStyle = PAPER;
    roundRect(ctx, sx(r.x), sy(r.y), px(r.w), px(r.h), px(2));
    ctx.fill();
  }
  drawCardOnRect(ctx, view, r, state);
}

function drawThumbGuide(ctx, view, x, y, active, hint) {
  const sxv = view.sx(x);
  const syv = view.sy(y);
  const r = view.px(THUMB_GUIDE_R);
  ctx.save();
  ctx.beginPath();
  ctx.arc(sxv, syv, r, 0, Math.PI * 2);
  ctx.fillStyle = rgba(HUD_BG, active ? 0.22 : hint ? 0.16 : 0.1);
  ctx.fill();
  ctx.strokeStyle = rgba(FRAME, active ? 0.95 : 0.7);
  ctx.lineWidth = Math.max(1.6, view.px(active ? 2.2 : 1.6));
  ctx.stroke();
  ctx.restore();
}

function leftThumbPos(left, state) {
  const height = heightOf(state);
  if (left?.active && Number.isFinite(Number(left.x)) && Number.isFinite(Number(left.y))) {
    return {
      x: clamp(left.x, GROOVE_CX - GROOVE_W / 2, GROOVE_CX + GROOVE_W / 2),
      y: clamp(left.y, GROOVE_Y0, GROOVE_Y1),
      active: true,
    };
  }
  return { x: GROOVE_CX, y: yAtHeight(height), active: false };
}

function rightThumbPos(right, state) {
  if (right?.active && Number.isFinite(Number(right.x)) && Number.isFinite(Number(right.y))) {
    const r = boardRect();
    return {
      x: clamp(right.x, r.x, r.x + r.w),
      y: clamp(right.y, r.y, r.y + r.h),
      active: true,
    };
  }
  if (state?.right?.cardOn) {
    const p = normToBoard(Number(state.right.cardX) || 0.5, Number(state.right.cardY) || 0.5);
    return { x: p.x, y: p.y, active: false };
  }
  return { x: BOARD_CX, y: BOARD_CY, active: false };
}

function drawMinimap(ctx, view, state) {
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);
  const box = MINIMAP;
  ctx.save();
  ctx.fillStyle = rgba(HUD_BG, 0.92);
  roundRect(ctx, sx(box.x), sy(box.y), px(box.w), px(box.h), px(4));
  ctx.fill();
  ctx.strokeStyle = rgba(INK, 0.55);
  ctx.lineWidth = Math.max(1.2, px(1.2));
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.font = `700 ${Math.max(10, px(11))}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("焼き", sx(box.x + 6), sy(box.y + 4));

  const prints = printsOf(state);
  const n = Math.max(1, prints.length || (Array.isArray(state?.params?.prints) ? state.params.prints.length : 1));
  const list = prints.length ? prints : state?.params?.prints || [];
  const gap = 4;
  const innerW = box.w - 12;
  const pw = (innerW - gap * (n - 1)) / n;
  const ph = Math.min(58, pw * 0.68);
  const oy = box.y + 22;
  const cur = currentPrint(state);
  const height = heightOf(state);

  list.slice(0, n).forEach((p, i) => {
    const rect = {
      x: box.x + 6 + i * (pw + gap),
      y: oy,
      w: pw,
      h: ph,
    };
    const showCard = cur && p === cur;
    drawImageOnRect(ctx, view, rect, p, state, {
      height: Number(p?.targetHeight) ?? height,
      reveal: p?.stage === "done" || p?.stage === "develop",
    });
    if (showCard) drawCardOnRect(ctx, view, rect, state);
    if (cur && p === cur) {
      ctx.strokeStyle = RIM;
      ctx.lineWidth = Math.max(1.8, px(2));
      roundRect(ctx, sx(rect.x - 1), sy(rect.y - 1), px(rect.w + 2), px(rect.h + 2), px(2));
      ctx.stroke();
    }
  });

  // いまの高さ（溝の縮小）
  const gx = box.x + 8;
  const gy = box.y + box.h - 18;
  const gw = box.w - 16;
  ctx.fillStyle = rgba("#2e2c28", 0.9);
  roundRect(ctx, sx(gx), sy(gy), px(gw), px(8), px(3));
  ctx.fill();
  for (const p of list) {
    const th = Number(p?.targetHeight);
    if (!Number.isFinite(th)) continue;
    const x = gx + th * gw;
    ctx.fillStyle = FRAME;
    ctx.fillRect(sx(x - 0.8), sy(gy - 1), px(1.6), px(10));
  }
  const hx = gx + height * gw;
  ctx.beginPath();
  ctx.arc(sx(hx), sy(gy + 4), px(4), 0, Math.PI * 2);
  ctx.fillStyle = HEAD;
  ctx.fill();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = Math.max(1.2, px(1.2));
  ctx.stroke();
  ctx.restore();
}

export function drawTitlePreview(canvas, state) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  const cssW = Math.max(1, canvas.clientWidth || 240);
  const cssH = Math.max(1, canvas.clientHeight || 100);
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2.5);
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const view = {
    sx: (x) => x,
    sy: (y) => y,
    px: (u) => u,
  };
  ctx.fillStyle = HUD_BG;
  ctx.fillRect(0, 0, cssW, cssH);
  const prints = state?.params?.prints || printsOf(state);
  const n = Math.max(1, (prints || []).length);
  const gap = 6;
  const pad = 8;
  const pw = (cssW - pad * 2 - gap * (n - 1)) / n;
  const ph = Math.min(cssH - 16, pw * 0.68);
  const oy = (cssH - ph) / 2;
  (prints || []).forEach((p, i) => {
    const rect = { x: pad + i * (pw + gap), y: oy, w: pw, h: ph };
    drawImageOnRect(ctx, view, rect, { ...p, stage: "wait", midAccum: 0, regions: (p.regions || []).map((r) => ({ ...r, accum: 0 })) }, state, {
      height: Number(p?.targetHeight) || 0.5,
      neg: negKind(state),
    });
  });
}

/** 終了画面: 上げた焼きを見本の枠と重ねて並べる（フェーズ3）。 */
export function drawResultPrints(canvas, state) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  const cssW = Math.max(1, canvas.clientWidth || 240);
  const cssH = Math.max(1, canvas.clientHeight || 160);
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2.5);
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const view = { sx: (x) => x, sy: (y) => y, px: (u) => u };
  ctx.fillStyle = "#1c1412";
  ctx.fillRect(0, 0, cssW, cssH);
  const prints = printsOf(state) || [];
  const n = Math.max(1, prints.length);
  const cols = n <= 2 ? n : n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const pad = 8;
  const gap = 6;
  let pw = (cssW - pad * 2 - gap * (cols - 1)) / cols;
  let ph = pw * 0.64;
  const maxPh = (cssH - pad * 2 - gap * (rows - 1)) / rows;
  if (ph > maxPh) {
    ph = maxPh;
    pw = ph / 0.64;
  }
  const ox = (cssW - (cols * pw + (cols - 1) * gap)) / 2;
  const oy = (cssH - (rows * ph + (rows - 1) * gap)) / 2;
  prints.forEach((p, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const rect = { x: ox + c * (pw + gap), y: oy + r * (ph + gap), w: pw, h: ph };
    const used = p && (p.stage === "done" || p.stage === "develop" || (Number(p.midAccum) || 0) > 0);
    if (used) {
      drawImageOnRect(ctx, view, rect, p, state, { reveal: true, height: Number(p?.targetHeight) || 0.5 });
    } else {
      ctx.strokeStyle = rgba(RIM, 0.45);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
}

export function drawScene(ctx, state, opts = {}) {
  const canvas = ctx.canvas;
  const { cssW, cssH, dpr } = syncCanvasSize(canvas);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const base = makeView(cssW, cssH);
  const reduced = !!opts.reducedMotion;
  const fx = opts.fx;
  const zoom = revealZoom(fx, reduced);
  const view =
    zoom === 1
      ? base
      : {
          ...base,
          sx(x) {
            return base.sx(PAPER_CX + (x - PAPER_CX) * zoom);
          },
          sy(y) {
            return base.sy(PAPER_CY + (y - PAPER_CY) * zoom);
          },
          px(wu) {
            return base.px(wu * zoom);
          },
        };

  fillWall(ctx, base);
  drawRoom(ctx, view, fx, reduced);
  drawBench(ctx, view);
  drawEnlarger(ctx, view, state, fx, reduced);

  const playing = state?.status === "playing";
  const phase = state?.phase;
  const showControls = playing && phase !== "reveal";

  if (showControls || state?.status === "title") {
    drawGroove(ctx, view, state, fx);
    if (showControls) drawBoard(ctx, view, state);
  }

  if (showControls) {
    const leftPos = leftThumbPos(opts.left, state);
    const rightPos = rightThumbPos(opts.right, state);
    drawThumbGuide(ctx, view, leftPos.x, leftPos.y, leftPos.active, !!state?.hintLeft);
    drawThumbGuide(ctx, view, rightPos.x, rightPos.y, rightPos.active, !!state?.hintRight);
    drawMotionGuides(ctx, view, state);
  }

  // 印画と覆いの縁は指より手前
  drawEaselAndPrint(ctx, view, state, fx, reduced);

  if (playing || state?.status === "title") drawMinimap(ctx, base, state);

  drawFx(ctx, fx, { ...view, reducedMotion: reduced }, state);
}
