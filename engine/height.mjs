/** Positions → height. Checkable pure functions. */

import {
  GROOVE_CX,
  GROOVE_SLACK,
  HEIGHT_TAU,
  START_H,
  TAP_HOLD,
  TAP_PATH,
  clamp,
  heightDesired,
  inGroove,
  pointOnGroove,
  yFromHeight,
} from "./constants.mjs";

export { heightDesired, inGroove, pointOnGroove, yFromHeight };

export function emptyLeft() {
  return {
    height: START_H,
    heightDes: START_H,
    path: 0,
    holdT: 0,
    px: GROOVE_CX,
    py: yFromHeight(START_H),
    hasPrev: false,
  };
}

/**
 * Update height from a left-hand sample.
 * The target is the contact y (groove top is 1, bottom is 0).
 * When inactive, height stays (no snap back). A short tap (path < 10wu
 * and hold under TAP_HOLD) does not change height.
 */
export function updateHeight(left, pos, dt, active) {
  const next = {
    height: clamp(Number(left?.height) ?? START_H, 0, 1),
    heightDes: clamp(Number(left?.heightDes) ?? Number(left?.height) ?? START_H, 0, 1),
    path: Number(left?.path) || 0,
    holdT: Number(left?.holdT) || 0,
    px: Number(left?.px) || GROOVE_CX,
    py: Number(left?.py) || yFromHeight(START_H),
    hasPrev: !!left?.hasPrev,
  };
  const step = Math.max(0, Number(dt) || 0);

  if (!active || !pos || !inGroove(pos.x, pos.y, GROOVE_SLACK)) {
    next.hasPrev = false;
    next.path = 0;
    next.holdT = 0;
    next.heightDes = next.height;
    return next;
  }

  if (next.hasPrev) next.path += Math.hypot(Number(pos.x) - next.px, Number(pos.y) - next.py);
  next.holdT += step;
  next.px = Number(pos.x);
  next.py = Number(pos.y);
  next.hasPrev = true;

  const isTap = next.path < TAP_PATH && next.holdT < TAP_HOLD;
  if (!isTap) next.heightDes = heightDesired(pos.y);
  if (step > 0) {
    next.height += (next.heightDes - next.height) * (1 - Math.exp(-step / HEIGHT_TAU));
    next.height = clamp(next.height, 0, 1);
  }
  return next;
}

export function pointOnStartGroove() {
  return pointOnGroove(START_H);
}
