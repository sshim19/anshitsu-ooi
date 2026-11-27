/** Prints and regions, accum, tone / size, ruined checks. */

import {
  CARE_BLANK,
  CARE_EXTREME,
  CARE_RUINED,
  CARE_SKIP,
  DEV_DUR,
  E0,
  EXPOSE_EPS,
  EXTREME_HI,
  EXTREME_LO,
  RUINED_HI,
  RUINED_LO,
  SCORE_CARE,
  SCORE_KEEP,
  SCORE_SIZE,
  SCORE_TONE,
  SETTLE_DUR,
  TONE_QUALITY_FULL,
  TONE_QUALITY_ZERO,
  clamp,
  gradeForScore,
} from "./constants.mjs";
import { coverFactor, midCover, rateMul } from "./card.mjs";
import { closeness, keepInst, lightRate, sizeInst } from "./expose.mjs";

export function makePrints(params) {
  return (params?.prints || []).map((p) => ({
    appearT: Number(p.appearT) || 0,
    targetHeight: Number(p.targetHeight) || 0,
    baseDur: Number(p.baseDur) || 0,
    tailDur: Number(p.tailDur) || 0,
    stage: "wait",
    stageT: 0,
    midAccum: 0,
    regions: (p.regions || []).map((r) => ({
      kind: r.kind,
      cx: Number(r.cx) || 0,
      cy: Number(r.cy) || 0,
      r: Number(r.r) || 0,
      targetMul: Number(r.targetMul) || 1,
      accum: 0,
    })),
    sizeIntegral: 0,
    sizeTime: 0,
    tone: 0,
    size: 0,
    ruined: false,
    skipped: false,
  }));
}

export function toneOf(print) {
  if (!print || print.skipped || print.stage === "wait" || print.stage === "settle") return 0;
  if ((Number(print.sizeTime) || 0) < EXPOSE_EPS) return 0;
  const mid = closeness(print.midAccum, E0);
  const regs = (print.regions || []).map((r) => closeness(r.accum, E0 * (Number(r.targetMul) || 1)));
  const parts = [mid, ...regs];
  if (!parts.length) return 0;
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

export function sizeOf(print) {
  if (!print || print.skipped || print.stage === "wait" || print.stage === "settle") return 0;
  if ((Number(print.sizeTime) || 0) < EXPOSE_EPS) return 0;
  return (Number(print.sizeIntegral) || 0) / print.sizeTime;
}

export function finalizePrint(print) {
  print.tone = toneOf(print);
  print.size = sizeOf(print);
  const ratio = (Number(print.midAccum) || 0) / E0;
  print.ruined = ratio < RUINED_LO || ratio > RUINED_HI;
  print.skipped = false;
  return print;
}

function markSkipped(print) {
  print.skipped = true;
  print.tone = 0;
  print.size = 0;
  print.ruined = false;
}

/** 0 up to TONE_QUALITY_ZERO, rising linearly to 1 at TONE_QUALITY_FULL. */
export function toneQuality(toneFrac) {
  const t = Number(toneFrac) || 0;
  return clamp((t - TONE_QUALITY_ZERO) / Math.max(1e-9, TONE_QUALITY_FULL - TONE_QUALITY_ZERO), 0, 1);
}

export function scoreParts(s) {
  const prints = s.prints || [];
  const n = prints.length;
  const toneFrac = n ? prints.reduce((a, p) => a + toneOf(p), 0) / n : 0;
  const sizeFrac = n ? prints.reduce((a, p) => a + sizeOf(p), 0) / n : 0;
  const keepFrac = (Number(s.nKeep) || 0) < EXPOSE_EPS ? 0 : (Number(s.sumKeep) || 0) / s.nKeep;

  const skippedN = prints.filter((p) => p.skipped || p.stage === "wait").length;
  const skippedFrac = n ? skippedN / n : 0;

  const reachedDev = prints.filter((p) => p.stage === "develop" || p.stage === "done" || p.ruined);
  const extremeN = reachedDev.filter((p) => {
    const ratio = (Number(p.midAccum) || 0) / E0;
    return ratio < EXTREME_LO || ratio > EXTREME_HI;
  }).length;
  const extremeFrac = reachedDev.length ? extremeN / reachedDev.length : 0;

  const ruinedN = prints.filter((p) => p.ruined).length;
  const ruinedFrac = n ? ruinedN / n : 0;
  const care = 1 - clamp(
    CARE_SKIP * skippedFrac +
      CARE_RUINED * ruinedFrac +
      CARE_EXTREME * extremeFrac +
      CARE_BLANK * clamp(ruinedN / Math.max(1, n), 0, 1),
    0,
    1,
  );

  // フェーズ3 補記: size / keep / care only count in proportion to how well the
  // prints are toned, so a sloppy print does not bank near-free points.
  const quality = toneQuality(toneFrac);
  const raw =
    100 * (SCORE_TONE * toneFrac + quality * (SCORE_SIZE * sizeFrac + SCORE_KEEP * keepFrac + SCORE_CARE * care));
  const score = Math.round(clamp(raw, 0, 100));
  return { toneFrac, sizeFrac, keepFrac, care, score, grade: gradeForScore(score) };
}

export function printsComplete(s) {
  const prints = s.prints || [];
  if (!prints.length) return false;
  return prints.every((p) => p.stage === "done");
}

export function activePrint(s) {
  const prints = s.prints || [];
  for (let i = 0; i < prints.length; i++) {
    if (prints[i].stage !== "done") return prints[i];
  }
  return null;
}

export function activeIndex(s) {
  const prints = s.prints || [];
  for (let i = 0; i < prints.length; i++) {
    if (prints[i].stage !== "done") return i;
  }
  return -1;
}

function exposeFor(s, print, dt) {
  const step = Math.max(0, Number(dt) || 0);
  if (step <= 0) return;
  const rate0 = lightRate(s.left?.height);
  const midC = midCover(s.right);
  print.midAccum += rate0 * rateMul(midC) * step;
  for (const region of print.regions || []) {
    const c = coverFactor(s.right, region);
    region.accum += rate0 * rateMul(c) * step;
  }
  const si = sizeInst(s.left?.height, print.targetHeight);
  print.sizeIntegral += si * step;
  print.sizeTime += step;
  const ki = keepInst(print.stage, midC);
  s.sumKeep = (Number(s.sumKeep) || 0) + ki * step;
  s.nKeep = (Number(s.nKeep) || 0) + step;
  s.sizeInst = si;
  s.keepInst = ki;
  s.midCover = midC;
  s.lightRate = rate0;
}

function enter(print, stage) {
  print.stage = stage;
  print.stageT = 0;
}

/**
 * Advance prints by dt at time `now` (playT at the start of the tick).
 * Stage leftovers are consumed inside the same dt so accum stays tight.
 */
export function stepPrints(s, dt, now) {
  const total = Math.max(0, Number(dt) || 0);
  const start = Number(now) || 0;
  let t = 0;
  let guard = 0;
  while (t + 1e-15 < total && guard++ < 24) {
    const print = activePrint(s);
    if (!print) break;

    if (print.stage === "wait") {
      const appearAt = Number(print.appearT) || 0;
      if (start + t + 1e-12 < appearAt) break;
      enter(print, "settle");
      continue;
    }

    if (print.stage === "settle") {
      const left = Math.max(0, SETTLE_DUR - (Number(print.stageT) || 0));
      const step = Math.min(total - t, left);
      print.stageT += step;
      t += step;
      if (print.stageT + 1e-12 >= SETTLE_DUR) enter(print, "base");
      else break;
      continue;
    }

    if (print.stage === "base" || print.stage === "tail") {
      const dur = print.stage === "base" ? Number(print.baseDur) || 0 : Number(print.tailDur) || 0;
      const left = Math.max(0, dur - (Number(print.stageT) || 0));
      const step = Math.min(total - t, left);
      exposeFor(s, print, step);
      print.stageT += step;
      t += step;
      if (print.stageT + 1e-12 >= dur) {
        if (print.stage === "base") enter(print, "tail");
        else enter(print, "develop");
      } else break;
      continue;
    }

    if (print.stage === "develop") {
      const left = Math.max(0, DEV_DUR - (Number(print.stageT) || 0));
      const step = Math.min(total - t, left);
      print.stageT += step;
      t += step;
      if (print.stageT + 1e-12 >= DEV_DUR) {
        finalizePrint(print);
        print.stage = "done";
        print.stageT = 0;
      } else break;
      continue;
    }

    break;
  }
}

export function freezeUnfinished(s) {
  for (const print of s.prints || []) {
    if (print.stage === "wait") markSkipped(print);
    else if (print.stage === "settle") {
      print.tone = 0;
      print.size = 0;
    } else if (print.stage === "base" || print.stage === "tail") {
      print.tone = toneOf(print);
      print.size = sizeOf(print);
    } else if (print.stage === "develop") {
      finalizePrint(print);
    }
  }
}

export function recount(s) {
  const prints = s.prints || [];
  s.printsTotal = prints.length;
  s.printsDone = prints.filter((p) => p.stage === "done").length;
  s.ruined = prints.filter((p) => p.ruined).length;
  s.skipped = prints.filter((p) => p.skipped).length;
  const parts = scoreParts(s);
  if (s.finishedAt == null) {
    s.toneFrac = parts.toneFrac;
    s.sizeFrac = parts.sizeFrac;
    s.keepFrac = parts.keepFrac;
    s.care = parts.care;
  }
  const cur = activePrint(s);
  const exposing = !!(cur && (cur.stage === "base" || cur.stage === "tail"));
  s.exposeOn = exposing;
  s.activeIndex = activeIndex(s);
  if (!exposing) {
    s.sizeInst = 0;
    s.keepInst = 0;
    s.midCover = midCover(s.right);
    s.lightRate = lightRate(s.left?.height);
  }
  return parts;
}
