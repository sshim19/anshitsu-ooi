/**
 * 重ねの開示、吹き出し、現像、かぶる、状態の案内。
 * 終了画面には判定の吹き出しを残さない。
 */

import * as constants from "../engine/constants.mjs";
import { dailyCondition, formatScore, gradeCallout } from "./share.mjs";

export const JUDGE_BALLOON_OFFSET = constants.JUDGE_BALLOON_OFFSET ?? 70;
export const BITS_CAP = 16;
export const RUINED_FLASH = 1.4;
export const NEAR_TIME = constants.NEAR_TIME ?? constants.NEAR_PAPER ?? 0.8;
export const SIZE_INNER = constants.SIZE_INNER ?? 0.07;
export const SIZE_OUTER = constants.SIZE_OUTER ?? 0.28;
export const CARD_R = constants.CARD_R ?? 0.2;
export const E0 = constants.E0 ?? 1;
export const LIGHT_GAIN = constants.LIGHT_GAIN ?? 0.345;
export const HEIGHT_REF = constants.HEIGHT_REF ?? 0.55;
export const COVER_MUL = constants.COVER_MUL ?? 0.12;
export const CLEAR_HEIGHT = constants.CLEAR_HEIGHT ?? 0.14;

export const PAPER_CX = constants.PAPER_CX ?? constants.PRINT_CX ?? 422;
export const PAPER_CY = constants.PAPER_CY ?? constants.PRINT_CY ?? 118;
export const PAPER_W = constants.PAPER_W ?? constants.PRINT_W ?? 200;
export const PAPER_H = constants.PAPER_H ?? constants.PRINT_H ?? 128;
export const PRINT_SCALE_LO = constants.PRINT_SCALE_LO ?? 0.78;
export const PRINT_SCALE_HI = constants.PRINT_SCALE_HI ?? 1.22;
export const MID_X = constants.MID_X ?? 0.5;
export const MID_Y = constants.MID_Y ?? 0.5;
export const MID_R = constants.MID_R ?? 0;
export const PLACE_TIME = constants.PLACE_TIME ?? 1.2;

export const LESSON_TEXT = "明るいところは指を置いて覆い、暗いところは指を離す";
export const LESSON_SUB = "上へずらすと焼きは大きくなり、光は弱くなります";

const FONT = `"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif`;

export function clamp(n, a, b) {
  return Math.max(a, Math.min(b, Number(n) || 0));
}

export function clamp01(n) {
  return clamp(n, 0, 1);
}

function rgba(hex, a) {
  const n = parseInt(String(hex || "#ffffff").replace("#", ""), 16);
  if (!Number.isFinite(n)) return `rgba(255, 255, 255, ${a})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function printsOf(state) {
  return Array.isArray(state?.prints) ? state.prints : [];
}

export function paperScale(height) {
  return PRINT_SCALE_LO + (PRINT_SCALE_HI - PRINT_SCALE_LO) * clamp01(height);
}

export function paperRect(height) {
  const s = paperScale(height);
  const w = PAPER_W * s;
  const h = PAPER_H * s;
  return {
    x: PAPER_CX - w / 2,
    y: PAPER_CY - h / 2,
    w,
    h,
    cx: PAPER_CX,
    cy: PAPER_CY,
  };
}

export function paperToWorld(nx, ny, height) {
  const r = paperRect(height);
  return {
    x: r.x + clamp01(nx) * r.w,
    y: r.y + clamp01(ny) * r.h,
  };
}

export function midProbe(print) {
  const mid = print?.mid || print?.midProbe;
  if (mid && Number.isFinite(Number(mid.cx)) && Number.isFinite(Number(mid.cy))) {
    return { cx: Number(mid.cx), cy: Number(mid.cy), r: Number(mid.r) || 0 };
  }
  return { cx: MID_X, cy: MID_Y, r: MID_R };
}

/**
 * 覆いの下にいる割合 0..1。cardOn でなければ 0。
 */
export function coverAt(state, cx, cy, r = 0) {
  if (!state?.right?.cardOn) return 0;
  const cardX = Number(state.right.cardX);
  const cardY = Number(state.right.cardY);
  if (!Number.isFinite(cardX) || !Number.isFinite(cardY)) return 0;
  const dist = Math.hypot(cardX - cx, cardY - cy);
  const rad = Number(r) || 0;
  const inner = CARD_R - 0.25 * rad;
  const outer = CARD_R + 0.25 * rad;
  if (dist <= inner) return 1;
  if (dist >= outer) return 0;
  return 1 - (dist - inner) / Math.max(1e-6, outer - inner);
}

export function lightRateOf(state, height) {
  const live = Number(state?.lightRate);
  if (Number.isFinite(live) && height == null) return live;
  const h = height ?? (Number(state?.left?.height) || 0);
  return LIGHT_GAIN / (HEIGHT_REF + clamp01(h)) ** 2;
}

export function heightOf(state) {
  const h = Number(state?.left?.height);
  return Number.isFinite(h) ? clamp01(h) : 0.42;
}

export function currentPrint(state) {
  const prints = printsOf(state);
  const order = ["base", "tail", "settle", "develop"];
  for (const st of order) {
    const found = prints.find((p) => p && p.stage === st);
    if (found) return found;
  }
  return null;
}

export function ruinedCount(state) {
  if (Number.isFinite(Number(state?.ruined))) return Number(state.ruined);
  return printsOf(state).filter((p) => p?.ruined).length;
}

export function inSizeBand(height, target, inner = SIZE_INNER) {
  if (!Number.isFinite(Number(target))) return false;
  return Math.abs(height - target) <= inner;
}

/**
 * 再生中の短い状態案内。優先は設計どおり。
 * @param {object} [state]
 * @param {{ ruinedFlash?: number }} [opts]
 * @returns {string}
 */
export function statusFrom(state, opts = {}) {
  if (state?.status !== "playing" || state?.phase !== "play") return "";
  if ((Number(opts.ruinedFlash) || 0) > 0.05) return "かぶった";

  const prints = printsOf(state);
  const playT = Number(state?.playT) || 0;
  const height = heightOf(state);

  let nextIn = Infinity;
  for (const p of prints) {
    if (!p || p.stage !== "wait") continue;
    const appear = Number(p.appearT);
    if (!Number.isFinite(appear)) continue;
    const dt = appear - playT;
    if (dt >= 0 && dt <= NEAR_TIME) nextIn = Math.min(nextIn, dt);
  }
  if (Number.isFinite(nextIn) && nextIn <= NEAR_TIME) return "次の紙";

  const cur = currentPrint(state);
  if (!cur) return "";
  const stage = cur.stage;
  const targetH = Number(cur.targetHeight);
  const hErr = Number.isFinite(targetH) ? height - targetH : 0;
  const mid = midProbe(cur);
  const midCoverLive = Number(state?.midCover);
  const midCover = Number.isFinite(midCoverLive)
    ? clamp01(midCoverLive)
    : coverAt(state, mid.cx, mid.cy, mid.r);
  const midAccum = Number(cur.midAccum) || 0;
  const regions = Array.isArray(cur.regions) ? cur.regions : [];

  if (stage === "settle") {
    if (Number.isFinite(targetH) && Math.abs(hErr) >= SIZE_OUTER) return "高さを合わせる";
    return "";
  }

  const exposing = stage === "base" || stage === "tail";
  if (!exposing) return "";

  if (stage === "base") {
    for (const r of regions) {
      if (r?.kind !== "dodge") continue;
      const c = coverAt(state, Number(r.cx), Number(r.cy), Number(r.r) || 0);
      if (c < 0.55) return "明るいところを覆う";
    }
  }

  if (stage === "tail") {
    if (midCover < 0.55) return "まん中を覆う";
    for (const r of regions) {
      if (r?.kind !== "burn") continue;
      const c = coverAt(state, Number(r.cx), Number(r.cy), Number(r.r) || 0);
      if (c >= 0.55) return "暗いところは開ける";
    }
  }

  if (Number.isFinite(targetH)) {
    if (hErr < -CLEAR_HEIGHT) return "頭が低い";
    if (hErr > CLEAR_HEIGHT) return "頭が高い";
  }

  const nonDodge = regions.filter((r) => r?.kind !== "dodge");
  // フェーズ3: warn about thin exposure only when the rest of the base cannot
  // bring mid up (not during every normal early exposure).
  const rate = Number(state?.lightRate) || 0;
  const remainBase = stage === "base" ? Math.max(0, (Number(cur.baseDur) || 0) - (Number(cur.stageT) || 0)) : 0;
  if (midAccum + rate * remainBase < E0 * 0.85) {
    const open =
      nonDodge.length === 0
        ? midCover < 0.55
        : nonDodge.some((r) => coverAt(state, Number(r.cx), Number(r.cy), Number(r.r) || 0) < 0.55);
    if (open) return "光が足りない";
  }
  if (midAccum > E0 * 1.15 && midCover < 0.55) return "焼けすぎ";

  const inBand = Number.isFinite(targetH) && Math.abs(hErr) <= SIZE_INNER;
  let neededOk = true;
  if (stage === "base") {
    for (const r of regions) {
      if (r?.kind === "dodge" && coverAt(state, Number(r.cx), Number(r.cy), Number(r.r) || 0) < 0.55) {
        neededOk = false;
      }
    }
  } else if (stage === "tail") {
    if (midCover < 0.75) neededOk = false;
    for (const r of regions) {
      if (r?.kind === "burn" && coverAt(state, Number(r.cx), Number(r.cy), Number(r.r) || 0) >= 0.55) {
        neededOk = false;
      }
    }
  }
  if (inBand && neededOk) return "焼いている";
  return "";
}

export function createFx() {
  return {
    clock: 0,
    bits: [],
    floats: [],
    lampPhase: 0,
    placeGlow: 0,
    revealZoom: 1,
    dailyAlpha: 0,
    lessonAlpha: 0,
    statusAlpha: 0,
    statusText: "",
    overlayX: PAPER_CX,
    overlayY: PAPER_CY,
    ruinedFlash: 0,
    lampSettle: 0,
    developGlow: 0,
    prev: null,
  };
}

export function resetFx(fx) {
  if (!fx) return;
  fx.clock = 0;
  fx.bits.length = 0;
  fx.floats.length = 0;
  fx.lampPhase = 0;
  fx.placeGlow = 0;
  fx.revealZoom = 1;
  fx.dailyAlpha = 0;
  fx.lessonAlpha = 0;
  fx.statusAlpha = 0;
  fx.statusText = "";
  fx.overlayX = PAPER_CX;
  fx.overlayY = PAPER_CY;
  fx.ruinedFlash = 0;
  fx.lampSettle = 0;
  fx.developGlow = 0;
  fx.prev = null;
}

function spawnBalloons(fx, state) {
  const grade = state?.grade || "early";
  const score = Math.max(0, Math.floor(Number(state?.score) || 0));
  fx.floats.length = 0;
  fx.floats.push({
    kind: "grade",
    text: gradeCallout(grade),
    age: 0,
    color: "#1c2430",
  });
  fx.floats.push({
    kind: "score",
    text: `${formatScore(score)}点`,
    age: 0,
    color: "#1c2430",
  });
}

function addBits(fx, kind, x, y, reduced) {
  if (reduced) return;
  const n = kind === "ruined" ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const ang = (Math.PI * 2 * i) / n + (kind === "ruined" ? 0.3 : 0);
    fx.bits.push({
      kind,
      x,
      y,
      vx: Math.cos(ang) * (18 + 22 * Math.random()),
      vy: Math.sin(ang) * (10 + 16 * Math.random()) - 20,
      r: kind === "ruined" ? 3.2 : 2.4,
      life: 0.55 + Math.random() * 0.35,
      max: 0.9,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 4,
      color: kind === "ruined" ? "#4a3020" : "#f0d8a8",
    });
  }
  if (fx.bits.length > BITS_CAP) fx.bits.splice(0, fx.bits.length - BITS_CAP);
}

export function syncFx(fx, state, dt, opts = {}) {
  if (!fx) return;
  const reduced = !!opts.reducedMotion;
  const t = Math.max(0, Number(dt) || 0);
  fx.clock += t;

  const playing = state?.status === "playing";
  const phase = state?.phase;
  const over = state?.status === "over" || state?.status === "title";

  if (over) {
    fx.floats.length = 0;
    fx.bits.length = 0;
    fx.statusAlpha = 0;
    fx.statusText = "";
    fx.dailyAlpha = 0;
    fx.lessonAlpha = 0;
    fx.ruinedFlash = 0;
    fx.placeGlow = 0;
    fx.developGlow = 0;
    fx.revealZoom = 1;
    fx.prev = {
      status: state?.status,
      phase: state?.phase,
      grade: state?.grade,
      score: state?.score,
      ruined: ruinedCount(state),
      developN: 0,
    };
    return;
  }

  if (!reduced && playing && (phase === "play" || phase === "place")) {
    fx.lampPhase += t * (phase === "play" ? 2.4 : 0.8);
  } else if (reduced) {
    fx.lampPhase = 0;
  }

  const placeT = Number(state?.phaseT) || 0;
  const placeTarget =
    playing && phase === "place" ? Math.min(1, placeT / PLACE_TIME) : phase === "play" || phase === "reveal" ? 1 : 0;
  fx.placeGlow += (placeTarget - fx.placeGlow) * (1 - Math.exp(-t / 0.16));

  const wantDaily = !!(playing && phase === "play" && state?.showDaily);
  fx.dailyAlpha += ((wantDaily ? 1 : 0) - fx.dailyAlpha) * (1 - Math.exp(-t / 0.2));

  const wantLesson = !!(playing && phase === "play" && state?.showLesson);
  fx.lessonAlpha += ((wantLesson ? 1 : 0) - fx.lessonAlpha) * (1 - Math.exp(-t / 0.2));

  const ruined = ruinedCount(state);
  const cur = currentPrint(state);
  if (ruined > (Number(fx.prev?.ruined) || 0)) {
    fx.ruinedFlash = RUINED_FLASH;
    addBits(fx, "ruined", PAPER_CX, PAPER_CY, reduced);
  } else {
    fx.ruinedFlash = Math.max(0, (Number(fx.ruinedFlash) || 0) - t);
  }

  const developN = printsOf(state).filter((p) => p?.stage === "develop" || p?.stage === "done").length;
  if (developN > (Number(fx.prev?.developN) || 0) && cur) {
    fx.developGlow = 1;
    addBits(fx, "develop", PAPER_CX, PAPER_CY, reduced);
  }
  fx.developGlow = Math.max(0, (Number(fx.developGlow) || 0) - t / 0.7);

  const nextStatus = statusFrom(state, { ruinedFlash: fx.ruinedFlash });
  if (nextStatus) fx.statusText = nextStatus;
  if (!playing || phase !== "play") {
    fx.statusAlpha = 0;
    if (!nextStatus) fx.statusText = "";
  } else {
    const wantStatus = nextStatus ? 1 : 0;
    fx.statusAlpha += (wantStatus - fx.statusAlpha) * (1 - Math.exp(-t / 0.16));
    if (fx.statusAlpha < 0.02 && !nextStatus) fx.statusText = "";
  }

  const targetH = Number(cur?.targetHeight);
  const settleWant = inSizeBand(heightOf(state), targetH) ? 1 : 0;
  fx.lampSettle += (settleWant - fx.lampSettle) * (1 - Math.exp(-t / 0.2));

  fx.overlayX = PAPER_CX;
  fx.overlayY = PAPER_CY;

  const prevPhase = fx.prev?.phase;
  if (prevPhase !== "reveal" && phase === "reveal") {
    spawnBalloons(fx, state);
  }

  const zoomWant = playing && phase === "reveal" && !reduced ? 1.05 : 1;
  fx.revealZoom += (zoomWant - (Number(fx.revealZoom) || 1)) * (1 - Math.exp(-t / 0.28));

  for (let i = fx.bits.length - 1; i >= 0; i--) {
    const p = fx.bits[i];
    p.life -= t;
    p.x += p.vx * t;
    p.y += p.vy * t;
    p.vy += 70 * t;
    p.vx *= Math.exp(-t / 0.45);
    p.rot += p.spin * t;
    if (p.life <= 0) fx.bits.splice(i, 1);
  }
  if (reduced) fx.bits.length = 0;
  if (fx.bits.length > BITS_CAP) fx.bits.splice(0, fx.bits.length - BITS_CAP);

  for (const f of fx.floats) {
    f.age = (Number(f.age) || 0) + t;
  }

  fx.prev = {
    status: state?.status,
    phase: state?.phase,
    grade: state?.grade,
    score: state?.score,
    ruined,
    developN,
  };
}

export function revealZoom(fx, reduced) {
  if (!fx) return 1;
  const z = Number(fx.revealZoom) || 1;
  if (reduced) return Math.min(z, 1.02);
  return z;
}

export function overlayCenter(fx) {
  return {
    x: Number(fx?.overlayX) || PAPER_CX,
    y: Number(fx?.overlayY) || PAPER_CY,
  };
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} fx
 * @param {{ sx: Function, sy: Function, px: Function, reducedMotion?: boolean }} view
 * @param {object} [state]
 */
export function drawFx(ctx, fx, view, state) {
  if (!fx) return;
  const reduced = !!view.reducedMotion;
  const sx = (x) => view.sx(x);
  const sy = (y) => view.sy(y);
  const px = (w) => view.px(w);

  for (const p of fx.bits) {
    const u = Math.max(0, Math.min(1, p.life / (p.max || 1)));
    ctx.save();
    ctx.translate(sx(p.x), sy(p.y));
    ctx.rotate(p.rot || 0);
    ctx.globalAlpha = 0.3 + 0.55 * u;
    ctx.fillStyle = p.color || "#f0d8a8";
    ctx.beginPath();
    ctx.ellipse(0, 0, px(p.r * 1.1), px(p.r * 1.5), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function pill(text, x, y, alpha, size = 13) {
    if (alpha <= 0.04 || !text) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `700 ${Math.max(11, px(size))}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(text).width;
    const padX = 8;
    const padY = 4;
    const h = Math.max(16, px(size + 2));
    ctx.fillStyle = rgba("#eef2f4", 0.94);
    ctx.strokeStyle = rgba("#1c2430", 0.58);
    ctx.lineWidth = Math.max(1.2, px(1.25));
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x - tw / 2 - padX, y - h / 2 - padY, tw + padX * 2, h + padY * 2, 6);
    } else {
      ctx.rect(x - tw / 2 - padX, y - h / 2 - padY, tw + padX * 2, h + padY * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1c2430";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  const playing = state?.status === "playing";
  const phase = state?.phase;
  if (playing && phase === "play") {
    const cx = sx(PAPER_CX);
    if (fx.dailyAlpha > 0.04) {
      pill(dailyCondition(state?.params), cx, sy(50), fx.dailyAlpha, 12);
    }
    if (fx.lessonAlpha > 0.04) {
      const ly = fx.dailyAlpha > 0.12 ? 76 : 56;
      pill(LESSON_TEXT, cx, sy(ly), fx.lessonAlpha, 15);
      pill(LESSON_SUB, cx, sy(ly + 22), fx.lessonAlpha * 0.95, 12);
    }
    if (fx.statusAlpha > 0.05 && fx.statusText) {
      const pulse =
        reduced || fx.statusText !== "焼いている"
          ? 1
          : 1 + 0.03 * Math.sin((Number(fx.clock) || 0) * Math.PI * 2 * 2.0);
      ctx.save();
      ctx.translate(cx, sy(200));
      ctx.scale(pulse, pulse);
      pill(fx.statusText, 0, 0, fx.statusAlpha, 15);
      ctx.restore();
    }
  }

  const over = overlayCenter(fx);
  const bx = clamp(over.x, 240, 620);
  const by = clamp(over.y - JUDGE_BALLOON_OFFSET, 48, 210);
  const showBalloons = playing && phase === "reveal";
  for (let i = 0; showBalloons && i < fx.floats.length; i++) {
    const f = fx.floats[i];
    const age = Number(f.age) || 0;
    let pop = 1;
    if (!reduced) {
      if (age < 0.12) pop = 0.7 + 0.55 * (age / 0.12);
      else if (age < 0.22) pop = 1.25 - 0.25 * ((age - 0.12) / 0.1);
      else pop = 1;
    }
    const fade = Math.min(1, age / 0.08);
    const lift = reduced ? 0 : Math.min(8, age * 10);
    const row = f.kind === "grade" ? 0 : 22;
    const x = sx(bx);
    const y = sy(by + row) - px(lift);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.globalAlpha = fade;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const size = f.kind === "grade" ? Math.max(16, px(20)) : Math.max(13, px(15));
    ctx.font = `700 ${size}px ${FONT}`;
    const tw = ctx.measureText(f.text).width;
    ctx.fillStyle = rgba("#eef2f4", 0.92);
    const padX = 8;
    const padY = 4;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(-tw / 2 - padX, -size / 2 - padY, tw + padX * 2, size + padY * 2, 6);
    } else {
      ctx.rect(-tw / 2 - padX, -size / 2 - padY, tw + padX * 2, size + padY * 2);
    }
    ctx.fill();
    ctx.fillStyle = f.color || "#1c2430";
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
}
