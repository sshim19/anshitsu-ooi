/** Positions → cardOn, cardX, cardY and cover. Checkable pure functions. */

import {
  CARD_R,
  CARD_TAU,
  COVER_MUL,
  MID_R,
  MID_X,
  MID_Y,
  PAD_SLACK,
  clamp,
  cardDesired,
  inPad,
  pointOnPad,
} from "./constants.mjs";

export { cardDesired, inPad, pointOnPad };

export function emptyRight() {
  return {
    cardOn: false,
    cardX: 0.5,
    cardY: 0.5,
  };
}

/**
 * Update the card from a right-hand sample on the pad.
 * cardOn is true only while the pointer is held on the pad (plus slack).
 * When inactive, or off the pad, the card leaves the light path.
 */
export function updateCard(right, pos, dt, active) {
  const next = {
    cardOn: false,
    cardX: clamp(Number(right?.cardX) ?? 0.5, 0, 1),
    cardY: clamp(Number(right?.cardY) ?? 0.5, 0, 1),
  };
  const step = Math.max(0, Number(dt) || 0);
  const on = !!(active && pos && inPad(pos.x, pos.y, PAD_SLACK));
  if (!on) return next;

  const des = cardDesired(pos.x, pos.y);
  const wasOn = !!right?.cardOn;
  if (!wasOn) {
    next.cardX = des.x;
    next.cardY = des.y;
  } else if (step > 0) {
    const k = 1 - Math.exp(-step / CARD_TAU);
    next.cardX = clamp(next.cardX + (des.x - next.cardX) * k, 0, 1);
    next.cardY = clamp(next.cardY + (des.y - next.cardY) * k, 0, 1);
  }
  next.cardOn = true;
  return next;
}

/**
 * Cover of a probe (region or mid) by the card.
 * 1 when on-card and dist ≤ CARD_R - 0.25 * r, 0 when off or dist ≥ CARD_R + 0.25 * r, else linear.
 */
export function coverFactor(right, probe) {
  if (!right?.cardOn) return 0;
  const cx = Number(probe?.cx ?? probe?.x);
  const cy = Number(probe?.cy ?? probe?.y);
  const r = Number(probe?.r) || 0;
  const dist = Math.hypot((Number(right.cardX) || 0) - cx, (Number(right.cardY) || 0) - cy);
  const inner = CARD_R - 0.25 * r;
  const outer = CARD_R + 0.25 * r;
  if (dist <= inner + 1e-12) return 1;
  if (dist >= outer - 1e-12) return 0;
  const span = Math.max(1e-9, outer - inner);
  return 1 - (dist - inner) / span;
}

export function midCover(right) {
  return coverFactor(right, { cx: MID_X, cy: MID_Y, r: MID_R });
}

export function rateMul(cover) {
  const c = clamp(Number(cover) || 0, 0, 1);
  return 1 - c * (1 - COVER_MUL);
}

export function pointOnStartPad() {
  return pointOnPad(0.5, 0.5);
}
