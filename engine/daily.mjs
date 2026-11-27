/** dailyParams(rngState) → { params, rngState }. Idempotent daily negative. */

import {
  APPEAR_JITTER,
  BASE_MID,
  BURN_TAIL,
  DEV_DUR,
  HEIGHT_JITTER,
  HEIGHT_MAX,
  HEIGHT_MIN,
  NEG_TABLE,
  PLAY_TIME,
  REGION_EDGE,
  REGION_MID_DIST,
  REGION_R_MAX,
  REGION_R_MIN,
  SETTLE_DUR,
  START_H,
  DODGE_CLUSTER_MAX,
  DODGE_CLUSTER_MIN,
  OPPOSITE_GAP,
  clamp,
} from "./constants.mjs";
import { baseDurAt } from "./expose.mjs";
import { rngRange, rngStep } from "./rng.mjs";

function pickNeg(u) {
  if (u < 0.3) return "soft";
  if (u < 0.7) return "normal";
  return "hard";
}

function pickInt(a, lo, hi) {
  if (lo === hi) return { value: lo, a };
  const step = rngStep(a);
  const n = lo + Math.min(hi - lo, Math.floor(step.value * (hi - lo + 1)));
  return { value: n, a: step.a };
}

/**
 * フェーズ3 補記: the burn-in tail scales with the print's base exposure, so the
 * extra light on a burn region is the same share of mid on every print
 * (`tail` here is the tail of a print whose base is BASE_MID seconds).
 */
export function tailFor(baseDur, tail) {
  return tail * (Number(baseDur) || 0) / BASE_MID;
}

function spanOf(baseDur, tail) {
  return SETTLE_DUR + baseDur + tailFor(baseDur, tail) + DEV_DUR;
}

function layout(first, gaps, baseDurs, tailDur) {
  const appears = [first];
  let raw = first;
  let prevDone = first + spanOf(baseDurs[0] || 0, tailDur);
  for (let i = 0; i < gaps.length; i++) {
    raw += gaps[i];
    const appear = Math.max(raw, prevDone);
    appears.push(appear);
    prevDone = appear + spanOf(baseDurs[i + 1] || 0, tailDur);
  }
  return { appears, lastDone: prevDone };
}

/**
 * If the last print cannot finish developing within PLAY_TIME,
 * shrink gaps, then tail, then the first appearance, in that order.
 * firstPrint is never pulled earlier than the day's minimum.
 */
function fitTimeline(first, gaps, baseDurs, tailDur, firstMin) {
  let tFirst = first;
  let g = gaps.slice();
  let tail = tailDur;
  let laid = layout(tFirst, g, baseDurs, tail);
  if (laid.lastDone <= PLAY_TIME + 1e-9) return { first: tFirst, gaps: g, tailDur: tail, appears: laid.appears };

  const gapMin = 0;
  let extra = laid.lastDone - PLAY_TIME;
  for (let i = 0; i < g.length && extra > 1e-9; i++) {
    const cut = Math.min(extra, Math.max(0, g[i] - gapMin));
    g[i] -= cut;
    extra -= cut;
  }
  laid = layout(tFirst, g, baseDurs, tail);
  extra = Math.max(0, laid.lastDone - PLAY_TIME);

  const tailFloor = 0.4;
  if (extra > 1e-9 && tail > tailFloor) {
    // Cutting tail shortens every print; estimate a uniform cut then re-layout.
    const n = baseDurs.length;
    const cut = Math.min(tail - tailFloor, extra / Math.max(1, n));
    tail = Math.max(tailFloor, tail - cut);
    laid = layout(tFirst, g, baseDurs, tail);
    extra = Math.max(0, laid.lastDone - PLAY_TIME);
    if (extra > 1e-9 && tail > tailFloor) {
      tail = Math.max(tailFloor, tail - extra / Math.max(1, n));
      laid = layout(tFirst, g, baseDurs, tail);
      extra = Math.max(0, laid.lastDone - PLAY_TIME);
    }
  }

  if (extra > 1e-9 && tFirst > firstMin + 1e-9) {
    const cut = Math.min(extra, tFirst - firstMin);
    tFirst -= cut;
    laid = layout(tFirst, g, baseDurs, tail);
  }
  return { first: tFirst, gaps: g, tailDur: tail, appears: laid.appears };
}

function distMid(cx, cy) {
  return Math.hypot(cx - 0.5, cy - 0.5);
}

function overlaps(list, cx, cy, r, allowLight, kind) {
  for (const other of list) {
    const d = Math.hypot(other.cx - cx, other.cy - cy);
    let need = allowLight ? Math.min(other.r, r) * 0.35 : other.r + r;
    // フェーズ3 補記: a burn region never sits under the card that holds a highlight.
    if (kind && other.kind && kind !== other.kind) need = Math.max(need, OPPOSITE_GAP);
    if (d < need - 1e-12) return true;
  }
  return false;
}

const FALLBACK_SLOTS = [
  { cx: 0.22, cy: 0.22 },
  { cx: 0.78, cy: 0.22 },
  { cx: 0.22, cy: 0.78 },
  { cx: 0.78, cy: 0.78 },
  { cx: 0.2, cy: 0.5 },
  { cx: 0.8, cy: 0.5 },
  { cx: 0.5, cy: 0.2 },
  { cx: 0.5, cy: 0.8 },
];

function validRegion(cx, cy, r, list, allowLight, kind) {
  if (cx < REGION_EDGE - 1e-12 || cx > 1 - REGION_EDGE + 1e-12) return false;
  if (cy < REGION_EDGE - 1e-12 || cy > 1 - REGION_EDGE + 1e-12) return false;
  if (distMid(cx, cy) < REGION_MID_DIST - 1e-12) return false;
  if (distMid(cx, cy) < r - 1e-12) return false;
  if (overlaps(list, cx, cy, r, allowLight, kind)) return false;
  return true;
}

function placeRegions(a, neg, nRegions, dodgeMul, burnMul) {
  const kinds = [];
  if (neg === "soft") {
    const s = rngStep(a);
    a = s.a;
    kinds.push(s.value < 0.5 ? "dodge" : "burn");
  } else if (neg === "normal") {
    const s = rngStep(a);
    a = s.a;
    if (s.value < 0.5) kinds.push("dodge", "burn");
    else kinds.push("burn", "dodge");
  } else {
    for (let i = 0; i < nRegions; i++) {
      const s = rngStep(a);
      a = s.a;
      kinds.push(s.value < 0.5 ? "dodge" : "burn");
    }
  }

  const allowLight = neg === "hard";
  const list = [];
  for (let kind of kinds) {
    let placed = null;
    // Hard days: a second or third highlight sits beside the first one, so one
    // card can hold the whole bright patch (フェーズ3 補記). If no spot fits, it
    // becomes a burn region instead of a second, unreachable highlight.
    const anchor = neg === "hard" && kind === "dodge" ? list.find((o) => o.kind === "dodge") : null;
    if (anchor) {
      for (let attempt = 0; attempt < 16 && !placed; attempt++) {
        let pick = rngRange(a, 0, Math.PI * 2);
        a = pick.a;
        const ang = pick.value;
        pick = rngRange(a, DODGE_CLUSTER_MIN, DODGE_CLUSTER_MAX);
        a = pick.a;
        const d = pick.value;
        pick = rngRange(a, REGION_R_MIN, REGION_R_MAX);
        a = pick.a;
        const r = pick.value;
        const cx = anchor.cx + Math.cos(ang) * d;
        const cy = anchor.cy + Math.sin(ang) * d;
        if (validRegion(cx, cy, r, list, true, kind)) placed = { cx, cy, r };
      }
      if (!placed) kind = "burn";
    }
    for (let attempt = 0; attempt < 16 && !placed; attempt++) {
      let pick = rngRange(a, REGION_EDGE, 1 - REGION_EDGE);
      a = pick.a;
      const cx = pick.value;
      pick = rngRange(a, REGION_EDGE, 1 - REGION_EDGE);
      a = pick.a;
      const cy = pick.value;
      pick = rngRange(a, REGION_R_MIN, REGION_R_MAX);
      a = pick.a;
      const r = pick.value;
      if (validRegion(cx, cy, r, list, allowLight, kind)) placed = { cx, cy, r };
    }
    if (!placed) {
      const r = (REGION_R_MIN + REGION_R_MAX) / 2;
      for (const slot of FALLBACK_SLOTS) {
        if (validRegion(slot.cx, slot.cy, r, list, allowLight, kind)) {
          placed = { cx: slot.cx, cy: slot.cy, r };
          break;
        }
      }
    }
    if (!placed) {
      const r = REGION_R_MIN;
      for (const slot of FALLBACK_SLOTS) {
        if (validRegion(slot.cx, slot.cy, r, list, true)) {
          placed = { cx: slot.cx, cy: slot.cy, r };
          break;
        }
      }
    }
    if (placed) {
      list.push({
        kind,
        cx: placed.cx,
        cy: placed.cy,
        r: placed.r,
        targetMul: kind === "dodge" ? dodgeMul : burnMul,
      });
    }
  }
  return { list, a };
}

function clampFirstHeight(h, slack) {
  const lo = slack == null ? HEIGHT_MIN : clamp(START_H - slack, HEIGHT_MIN, HEIGHT_MAX);
  const hi = slack == null ? HEIGHT_MAX : clamp(START_H + slack, HEIGHT_MIN, HEIGHT_MAX);
  return clamp(h, lo, hi);
}

/**
 * Stream order: neg → height jitter → appear jitter → count and gaps → each targetHeight → regions.
 */
export function dailyParams(rngState) {
  let a = rngState >>> 0;
  let r = rngStep(a);
  a = r.a;
  const neg = pickNeg(r.value);
  const row = NEG_TABLE[neg];

  r = rngRange(a, -HEIGHT_JITTER, HEIGHT_JITTER);
  a = r.a;
  const heightJitter = r.value;

  r = rngRange(a, -APPEAR_JITTER, APPEAR_JITTER);
  a = r.a;
  const appearJitter = r.value;

  const nPick = pickInt(a, row.prints[0], row.prints[1]);
  a = nPick.a;
  const n = nPick.value;

  r = rngRange(a, row.firstPrint[0], row.firstPrint[1]);
  a = r.a;
  let first = clamp(r.value + appearJitter, row.firstPrint[0], row.firstPrint[1]);

  const gaps = [];
  for (let i = 0; i < n - 1; i++) {
    r = rngRange(a, row.gap[0], row.gap[1]);
    a = r.a;
    gaps.push(r.value);
  }

  const heights = [];
  for (let i = 0; i < n; i++) {
    r = rngRange(a, HEIGHT_MIN, HEIGHT_MAX);
    a = r.a;
    let h = clamp(r.value + heightJitter, HEIGHT_MIN, HEIGHT_MAX);
    if (i === 0) h = clampFirstHeight(h, row.firstHeightSlack);
    heights.push(h);
  }

  const baseDurs = heights.map((h) => baseDurAt(h));
  const fitted = fitTimeline(first, gaps, baseDurs, BURN_TAIL, row.firstPrint[0]);
  first = fitted.first;
  const appears = fitted.appears;
  const tailDur = fitted.tailDur;

  const prints = [];
  for (let i = 0; i < n; i++) {
    const nRegPick = pickInt(a, row.regions[0], row.regions[1]);
    a = nRegPick.a;
    const placed = placeRegions(a, neg, nRegPick.value, row.dodgeMul, row.burnMul);
    a = placed.a;
    prints.push({
      appearT: appears[i],
      targetHeight: heights[i],
      baseDur: baseDurs[i],
      tailDur: tailFor(baseDurs[i], tailDur),
      regions: placed.list,
    });
  }

  return {
    params: { neg, prints },
    rngState: a,
  };
}
