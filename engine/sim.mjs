/** tick(state, input, dt) → state. Place, play, reveal, finish. No DOM. */

import {
  DAILY_HINT_TIME,
  FINISH_MIN,
  FIXED_DT,
  LESSON_HINT_TIME,
  MAX_DT,
  PLACE_TIME,
  PLAY_TIME,
  REVEAL_TIME,
  START_H,
  TAP_HOLD,
  TAP_PATH,
} from "./constants.mjs";
import { emptyRight, inPad, updateCard } from "./card.mjs";
import { dailyParams } from "./daily.mjs";
import { emptyLeft, inGroove, updateHeight } from "./height.mjs";
import {
  freezeUnfinished,
  makePrints,
  printsComplete,
  recount,
  scoreParts,
  stepPrints,
} from "./paper.mjs";
import { hashSeed } from "./rng.mjs";

export { printsComplete, scoreParts };

export function previewScore(s) {
  if (!s) return 0;
  return scoreParts(s).score;
}

function clonePrint(p) {
  return {
    ...p,
    regions: (p.regions || []).map((r) => ({ ...r })),
  };
}

function cloneState(s) {
  return {
    ...s,
    params: s.params
      ? {
          ...s.params,
          prints: (s.params.prints || []).map((p) => clonePrint(p)),
        }
      : s.params,
    left: { ...(s.left || emptyLeft()) },
    right: { ...(s.right || emptyRight()) },
    prints: (s.prints || []).map((p) => clonePrint(p)),
  };
}

function hands(input) {
  const leftOn = !!input?.left?.active;
  const rightOn = !!input?.right?.active;
  return {
    leftOn,
    rightOn,
    leftPos: leftOn ? { x: Number(input.left.x), y: Number(input.left.y) } : null,
    rightPos: rightOn ? { x: Number(input.right.x), y: Number(input.right.y) } : null,
  };
}

export function updateBests(s) {
  if (s.score <= 0) return s;
  if (s.score > s.bestScore) s.bestScore = s.score;
  if (s.score > s.todayBestScore) s.todayBestScore = s.score;
  return s;
}

function refreshLive(s) {
  recount(s);
}

function lockScore(s) {
  if (s.finishedAt != null) return;
  freezeUnfinished(s);
  const parts = recount(s);
  s.toneFrac = parts.toneFrac;
  s.sizeFrac = parts.sizeFrac;
  s.keepFrac = parts.keepFrac;
  s.care = parts.care;
  s.score = parts.score;
  s.grade = parts.grade;
  s.finishedAt = s.playT;
  s.showDaily = false;
  s.showLesson = false;
  updateBests(s);
}

function goReveal(s) {
  s.phase = "reveal";
  s.phaseT = 0;
  s.showDaily = false;
  s.showLesson = false;
  s.right = { ...s.right, cardOn: false };
}

export function canFinish(s) {
  if (!s || s.status !== "playing" || s.phase !== "play") return false;
  if (s.finishedAt != null) return false;
  if (printsComplete(s)) return true;
  return s.playT + 1e-9 >= FINISH_MIN;
}

function finalizeFinish(s) {
  lockScore(s);
  goReveal(s);
}

function applyGestures(s, input, dt, active) {
  const h = hands(input);
  const leftPos = active && h.leftOn ? h.leftPos : null;
  const rightPos = active && h.rightOn ? h.rightPos : null;
  const prevH = s.left.height;

  s.left = updateHeight(s.left, leftPos, dt, !!(active && h.leftOn));
  s.right = updateCard(s.right, rightPos, dt, !!(active && h.rightOn));

  if (active && h.leftOn && leftPos && inGroove(leftPos.x, leftPos.y, 24)) {
    const moved =
      Math.abs(s.left.height - prevH) > 0.04 ||
      (Number(s.left.holdT) || 0) + 1e-12 >= TAP_HOLD ||
      (Number(s.left.path) || 0) + 1e-12 >= TAP_PATH;
    s._hintLeftHold = (Number(s._hintLeftHold) || 0) + dt;
    if (moved || s._hintLeftHold + 1e-12 >= TAP_HOLD) s.hintLeft = false;
  } else if (!h.leftOn) {
    s._hintLeftHold = 0;
  }

  if (active && h.rightOn && rightPos && inPad(rightPos.x, rightPos.y, 24) && s.right.cardOn) {
    s._hintRightHold = (Number(s._hintRightHold) || 0) + dt;
    if (s._hintRightHold + 1e-12 >= TAP_HOLD) s.hintRight = false;
  } else if (!h.rightOn) {
    s._hintRightHold = 0;
  }
}

function stepPlay(s, input, dt) {
  if (s.finishedAt != null) {
    s.playT += dt;
    s.phaseT += dt;
    s.showDaily = false;
    s.showLesson = false;
    s.right = { ...s.right, cardOn: false };
    return;
  }

  stepPrints(s, dt, s.playT);
  refreshLive(s);

  s.playT += dt;
  s.phaseT += dt;
  s.showDaily = s.playT < DAILY_HINT_TIME;
  s.showLesson = s.playT < LESSON_HINT_TIME;

  if (printsComplete(s)) {
    s.playT = Math.min(s.playT, PLAY_TIME);
    finalizeFinish(s);
  } else if (s.playT + 1e-9 >= PLAY_TIME) {
    s.playT = PLAY_TIME;
    finalizeFinish(s);
  } else if (input?.finish && canFinish(s)) {
    finalizeFinish(s);
  }
}

function holdStartPose(s) {
  s.left = { ...emptyLeft(), height: START_H, heightDes: START_H };
  s.right = emptyRight();
}

function stepPhase(s, input, dt) {
  if (s.status !== "playing") return;
  if (s.phase === "place") {
    s.phaseT += dt;
    holdStartPose(s);
    if (s.phaseT + 1e-9 >= PLACE_TIME) {
      const overflow = Math.max(0, s.phaseT - PLACE_TIME);
      s.phase = "play";
      s.phaseT = 0;
      s.playT = 0;
      s.showDaily = true;
      s.showLesson = true;
      if (overflow > 0) stepPlay(s, input, overflow);
    }
    return;
  }
  if (s.phase === "play") {
    stepPlay(s, input, dt);
    return;
  }
  if (s.phase === "reveal") {
    s.phaseT += dt;
    s.right = { ...s.right, cardOn: false };
    if (s.phaseT + 1e-9 >= REVEAL_TIME) s.status = "over";
  }
}

/**
 * Near-pure: same state+input+dt → same result. Does not mutate state or input.
 * Clamps dt to 50ms and steps play / phases at 1/60 + remainder.
 * Gestures are applied once per call with the frame dt (positions are samples, not per-substep).
 * When landscape is false, height stays, the card leaves the path, and time / exposure do not advance.
 */
export function tick(state, input, dt) {
  if (state.status !== "playing") return cloneState(state);
  const s = cloneState(state);
  const rawDt = Math.min(Math.max(Number(dt) || 0, 0), MAX_DT);
  if (!input?.landscape) {
    applyGestures(s, input, rawDt, false);
    s.right = { ...s.right, cardOn: false };
    return s;
  }
  applyGestures(s, input, rawDt, s.phase === "play");
  let left = rawDt;
  while (left > 0 && s.status === "playing") {
    const stepDt = Math.min(FIXED_DT, left);
    stepPhase(s, input, stepDt);
    left -= stepDt;
  }
  return s;
}

/**
 * Shared by 「仕舞う」, the time limit, and a completed set of prints.
 * No-op before 22s unless every print is done, and during place / reveal / when not playing.
 * Landscape is enforced by tick; a direct call assumes the caller already checked orientation.
 * A ruined print ends that sheet only; it does not lock the score.
 */
export function finishNow(state) {
  const s = cloneState(state);
  if (canFinish(s)) finalizeFinish(s);
  return s;
}

/** Fresh playing state. bestScore / todayBestScore are in-memory; persist elsewhere. */
export function createInitialState({ seed, dateJst, bestScore = 0, todayBestScore = 0 } = {}) {
  const rng0 = hashSeed(seed);
  const built = dailyParams(rng0);
  const params = built.params;
  const prints = makePrints(params);
  return {
    status: "playing",
    phase: "place",
    seed,
    dateJst: dateJst ?? null,
    phaseT: 0,
    playT: 0,
    rngState: built.rngState,
    params,
    left: emptyLeft(),
    right: emptyRight(),
    prints,
    printsDone: 0,
    printsTotal: prints.length,
    ruined: 0,
    skipped: 0,
    toneFrac: 0,
    sizeFrac: 0,
    keepFrac: 0,
    care: 1,
    nKeep: 0,
    sumKeep: 0,
    lightRate: 0,
    midCover: 0,
    sizeInst: 0,
    keepInst: 0,
    exposeOn: false,
    activeIndex: prints.length ? 0 : -1,
    score: 0,
    grade: null,
    finishedAt: null,
    bestScore: bestScore || 0,
    todayBestScore: todayBestScore || 0,
    hintLeft: true,
    hintRight: true,
    showDaily: false,
    showLesson: false,
    _hintLeftHold: 0,
    _hintRightHold: 0,
  };
}
