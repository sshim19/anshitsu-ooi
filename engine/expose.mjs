/** lightRate, base / tail duration, sizeInst, keepInst. Checkable pure functions. */

import {
  BASE_MID,
  BURN_TAIL,
  E0,
  HEIGHT_REF,
  KEEP_HI,
  KEEP_LO,
  LIGHT_GAIN,
  SIZE_INNER,
  SIZE_OUTER,
  TONE_INNER,
  TONE_OUTER,
  clamp,
} from "./constants.mjs";

export function lightRate(height) {
  const h = clamp(Number(height) || 0, 0, 1);
  const d = HEIGHT_REF + h;
  return LIGHT_GAIN / Math.max(1e-9, d * d);
}

/** Seconds for mid to reach E0 at the given sample height, lamp open. */
export function baseDurAt(height) {
  const rate = lightRate(height);
  if (rate <= 1e-12) return BASE_MID * 4;
  return E0 / rate;
}

/** Tail seconds for a print shown at `height` (scales with its base; フェーズ3 補記). */
export function tailDurAt(height) {
  if (height == null) return BURN_TAIL;
  return BURN_TAIL * baseDurAt(height) / BASE_MID;
}

export function sizeInst(height, targetHeight) {
  const d = Math.abs((Number(height) || 0) - (Number(targetHeight) || 0));
  if (d <= SIZE_INNER + 1e-12) return 1;
  if (d >= SIZE_OUTER - 1e-12) return 0;
  return 1 - (d - SIZE_INNER) / (SIZE_OUTER - SIZE_INNER);
}

/**
 * keepInst: during base, mid should be open; during tail, mid should be covered.
 */
export function keepInst(stage, midCover) {
  const c = Number(midCover) || 0;
  if (stage === "base") {
    if (c <= KEEP_LO + 1e-12) return 1;
    if (c >= KEEP_HI - 1e-12) return 0;
    return 1 - (c - KEEP_LO) / (KEEP_HI - KEEP_LO);
  }
  if (stage === "tail") {
    if (c >= KEEP_HI - 1e-12) return 1;
    if (c <= KEEP_LO + 1e-12) return 0;
    return (c - KEEP_LO) / (KEEP_HI - KEEP_LO);
  }
  return 0;
}

export function closeness(accum, target) {
  const t = Math.max(Number(target) || 0, 1e-9);
  const err = Math.abs((Number(accum) || 0) / t - 1);
  if (err <= TONE_INNER + 1e-12) return 1;
  if (err >= TONE_OUTER - 1e-12) return 0;
  return 1 - (err - TONE_INNER) / (TONE_OUTER - TONE_INNER);
}
