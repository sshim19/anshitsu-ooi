/** Dimensions, zones, time constants, light / card, grades, and storage keys. Y is down in wu. */

export const VIEW_W = 844;
export const VIEW_H = 390;

export const LEFT_X0 = 0;
export const LEFT_X1 = 400;
export const LEFT_Y0 = 44;
export const LEFT_Y1 = 390;

export const RIGHT_X0 = 444;
export const RIGHT_X1 = 844;
export const RIGHT_Y0 = 44;
export const RIGHT_Y1 = 390;
/** After assignment only: play.mjs may keep the right pointer this far past the edge. */
export const RIGHT_EDGE_SLACK = 24;

export const GROOVE_CX = 188;
export const GROOVE_CY = 300;
export const GROOVE_W = 56;
export const GROOVE_H = 160;
export const GROOVE_HALF = GROOVE_W / 2;
export const GROOVE_Y1 = 380;
export const GROOVE_Y0 = GROOVE_Y1 - GROOVE_H;
export const GROOVE_SLACK = 24;

export const PRINT_CX = 422;
export const PRINT_CY = 118;
export const PRINT_W = 200;
export const PRINT_H = 128;
export const PRINT_SCALE_LO = 0.78;
export const PRINT_SCALE_HI = 1.22;

export const PAD_CX = 656;
export const PAD_CY = 260;
export const PAD_W = 200;
export const PAD_H = 128;
export const PAD_X0 = PAD_CX - PAD_W / 2;
export const PAD_X1 = PAD_CX + PAD_W / 2;
export const PAD_Y0 = PAD_CY - PAD_H / 2;
export const PAD_Y1 = PAD_CY + PAD_H / 2;
export const PAD_SLACK = 24;

export const TAP_PATH = 10;
export const TAP_HOLD = 0.12;

export const PLACE_TIME = 1.2;
export const PLAY_TIME = 75;
export const FINISH_MIN = 22;
export const FINISH_MIN_TIME = FINISH_MIN;
export const REVEAL_TIME = 1.6;
export const DAILY_HINT_TIME = 2.5;
export const LESSON_HINT_TIME = 3.2;
export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;

export const MID_X = 0.5;
export const MID_Y = 0.5;
export const MID_R = 0;
export const HEIGHT_MIN = 0.18;
export const HEIGHT_MAX = 0.88;
export const HEIGHT_MID = 0.5;
export const REGION_EDGE = 0.12;
export const REGION_MID_DIST = 0.22;
export const REGION_R_MIN = 0.16;
export const REGION_R_MAX = 0.22;
export const APPEAR_JITTER = 0.2;
export const HEIGHT_JITTER = 0.03;
/** Hard days: extra highlights sit this far from the first one (one card covers the patch). */
export const DODGE_CLUSTER_MIN = 0.08;
export const DODGE_CLUSTER_MAX = 0.12;
/** Hard days: a burn center stays this far from any highlight center (beyond the card's reach). */
export const OPPOSITE_GAP = 0.3;

/** Design defaults (§3). Phase 2 may retune within ±35%. */
export const DESIGN_HEIGHT_TAU = 0.15;
export const DESIGN_CARD_TAU = 0.08;
export const DESIGN_START_H = 0.42;
export const DESIGN_HEIGHT_REF = 0.55;
export const DESIGN_LIGHT_GAIN = 0.345;
export const DESIGN_E0 = 1;
export const DESIGN_BASE_MID = 3.2;
export const DESIGN_BURN_TAIL = 1.4;
export const DESIGN_COVER_MUL = 0.12;
export const DESIGN_CARD_R = 0.2;
export const DESIGN_SETTLE_DUR = 1;
export const DESIGN_DEV_DUR = 0.7;
export const DESIGN_SIZE_INNER = 0.07;
export const DESIGN_SIZE_OUTER = 0.28;
export const DESIGN_TONE_INNER = 0.12;
export const DESIGN_TONE_OUTER = 0.45;
export const DESIGN_SCORE_TONE = 0.4;
export const DESIGN_SCORE_SIZE = 0.32;
export const DESIGN_SCORE_KEEP = 0.14;
export const DESIGN_SCORE_CARE = 0.14;

export const HEIGHT_TAU = 0.15;
export const CARD_TAU = 0.08;
export const START_H = 0.42;
export const HEIGHT_REF = 0.36;
export const LIGHT_GAIN = 0.231125;
export const E0 = 1;
export const BASE_MID = 3.2;
export const BURN_TAIL = 1.0;
export const COVER_MUL = 0.12;
export const CARD_R = 0.2;
export const SETTLE_DUR = 1;
export const DEV_DUR = 0.7;
export const SIZE_INNER = 0.05;
export const SIZE_OUTER = 0.22;
export const TONE_INNER = 0.14;
export const TONE_OUTER = 0.6;

export const SCORE_TONE = 0.5;
export const SCORE_SIZE = 0.25;
export const SCORE_KEEP = 0.14;
export const SCORE_CARE = 0.11;
/** フェーズ3: size / keep / care are scaled by clamp((toneFrac - ZERO) / (FULL - ZERO), 0, 1). */
export const TONE_QUALITY_ZERO = 0.25;
export const TONE_QUALITY_FULL = 0.65;

export const CARE_SKIP = 0.36;
export const CARE_RUINED = 0.28;
export const CARE_EXTREME = 0.2;
export const CARE_BLANK = 0.16;
export const RUINED_LO = 0.15;
export const RUINED_HI = 2.2;
export const EXTREME_LO = 0.35;
export const EXTREME_HI = 1.8;
export const KEEP_LO = 0.35;
export const KEEP_HI = 0.75;
export const EXPOSE_EPS = 1e-9;

export const NEG_TABLE = {
  soft: {
    neg: "soft",
    prints: [2, 3],
    regions: [1, 1],
    firstPrint: [6.4, 7.8],
    gap: [12, 16],
    firstHeightSlack: 0.1,
    dodgeMul: 0.62,
    burnMul: 1.32,
  },
  normal: {
    neg: "normal",
    prints: [3, 4],
    regions: [2, 2],
    firstPrint: [5.0, 6.4],
    gap: [10, 14],
    firstHeightSlack: 0.16,
    dodgeMul: 0.52,
    burnMul: 1.42,
  },
  hard: {
    neg: "hard",
    prints: [4, 5],
    regions: [2, 3],
    firstPrint: [4.0, 5.4],
    gap: [8, 12],
    firstHeightSlack: null,
    dodgeMul: 0.42,
    burnMul: 1.55,
  },
};

export const SCORE_LOFTY = 88;
export const SCORE_GOOD = 72;
export const SCORE_CLOSE = 55;
export const SCORE_OFF = 32;

export const JUDGE_BALLOON_OFFSET = 70;

export const STORAGE_BEST = "anshitsu-ooi:bestScore";
export const STORAGE_DAILY_PREFIX = "anshitsu-ooi:daily:";
export const STORAGE_MUTED = "anshitsu-ooi:muted";
export const SEED_PREFIX = "anshitsu-ooi:";

export const NEG_LABELS = { soft: "柔らかい", normal: "ふつう", hard: "硬い" };

export const GRADE_LABELS = {
  lofty: "よく焼けた",
  good: "よい覆い",
  close: "おしい",
  off: "かすれた",
  early: "まだ早い",
};

export const GRADE_BALLOONS = {
  lofty: "よく焼けた！",
  good: "よい覆い",
  close: "おしい",
  off: "かすれた",
  early: "まだ早い",
};

export const GRADE_SHARE = {
  lofty: "よく焼けた",
  good: "よい覆い",
  close: "おしい",
  off: "かすれた",
  early: "まだ早い",
};

export const GRADE_RESULT = {
  lofty: "よく焼けた印画",
  good: "よい覆い",
  close: "おしい",
  off: "かすれた",
  early: "まだ早い",
};

export function seedString(dateJst) {
  return SEED_PREFIX + dateJst;
}

export function dailyKey(dateJst) {
  return STORAGE_DAILY_PREFIX + dateJst;
}

export function gradeForScore(score) {
  const s = Number(score) || 0;
  if (s >= SCORE_LOFTY) return "lofty";
  if (s >= SCORE_GOOD) return "good";
  if (s >= SCORE_CLOSE) return "close";
  if (s >= SCORE_OFF) return "off";
  return "early";
}

export function clamp(x, lo, hi) {
  const n = Number(x);
  if (!Number.isFinite(n)) return lo;
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function heightDesired(y) {
  return clamp((GROOVE_Y1 - Number(y)) / GROOVE_H, 0, 1);
}

export function yFromHeight(height) {
  return GROOVE_Y1 - clamp(height, 0, 1) * GROOVE_H;
}

export function pointOnGroove(height, xOff = 0) {
  return { x: GROOVE_CX + xOff, y: yFromHeight(height) };
}

export function inGroove(x, y, slack = 0) {
  const dx = Math.abs(Number(x) - GROOVE_CX);
  const gy0 = GROOVE_Y0 - slack;
  const gy1 = GROOVE_Y1 + slack;
  return dx <= GROOVE_HALF + slack + 1e-12 && Number(y) >= gy0 - 1e-12 && Number(y) <= gy1 + 1e-12;
}

export function cardDesired(x, y) {
  return {
    x: clamp((Number(x) - PAD_X0) / PAD_W, 0, 1),
    y: clamp((Number(y) - PAD_Y0) / PAD_H, 0, 1),
  };
}

export function pointOnPad(cardX, cardY) {
  return {
    x: PAD_X0 + clamp(cardX, 0, 1) * PAD_W,
    y: PAD_Y0 + clamp(cardY, 0, 1) * PAD_H,
  };
}

export function inPad(x, y, slack = 0) {
  return (
    Number(x) >= PAD_X0 - slack - 1e-12 &&
    Number(x) <= PAD_X1 + slack + 1e-12 &&
    Number(y) >= PAD_Y0 - slack - 1e-12 &&
    Number(y) <= PAD_Y1 + slack + 1e-12
  );
}

export function printScale(height) {
  return PRINT_SCALE_LO + (PRINT_SCALE_HI - PRINT_SCALE_LO) * clamp(height, 0, 1);
}

export function restOffPad() {
  return { x: 500, y: 360 };
}
