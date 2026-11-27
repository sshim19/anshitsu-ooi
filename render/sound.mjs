/**
 * Web Audio だけで鳴らす効果音。ファイルもライブラリも使わない。
 * エンジンは触らず、state の変化から鳴らす音を決める。赤い灯の下の、落ち着いた作業の音にする。
 */

import * as constants from "../engine/constants.mjs";

export const MUTE_KEY = constants.STORAGE_MUTED ?? "anshitsu-ooi:muted";
const MASTER_GAIN = 0.34;

function readMuted(storage) {
  if (!storage) return false;
  try {
    const v = storage.getItem(MUTE_KEY);
    return v === "1" || v === "true";
  } catch {
    return false;
  }
}

function writeMuted(muted, storage) {
  if (!storage) return;
  try {
    storage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* ignore quota / private mode */
  }
}

export function loadMuted(storage = globalThis.localStorage) {
  return readMuted(storage);
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function printsOf(state) {
  return Array.isArray(state?.prints) ? state.prints : [];
}

function snapshot(state) {
  const prints = printsOf(state);
  const stages = prints.map((p) => p?.stage || "wait");
  const ruined =
    Number.isFinite(Number(state?.ruined))
      ? Number(state.ruined)
      : prints.filter((p) => p?.ruined).length;
  return {
    status: state?.status || "title",
    phase: state?.phase || "place",
    grade: state?.grade ?? null,
    score: Math.max(0, Math.floor(Number(state?.score) || 0)),
    seed: state?.seed || state?.dateJst || "",
    playT: Number(state?.playT) || 0,
    ruined,
    settleN: stages.filter((s) => s === "settle").length,
    baseN: stages.filter((s) => s === "base").length,
    developN: stages.filter((s) => s === "develop").length,
    cardOn: !!state?.right?.cardOn,
    height: Number(state?.left?.height) || 0,
    heightDes: Number(state?.left?.heightDes),
    exposeOn: stages.some((s) => s === "base" || s === "tail"),
  };
}

/**
 * 直前の snapshot と新しい state から、鳴らすべき単発の音を決める。純関数。
 * @returns {{
 *   type: "place"|"paper"|"cardOn"|"cardOff"|"expose"|"develop"|"ruined"|"reveal",
 *   grade?: string,
 *   score?: number
 * } | null}
 */
export function soundEvent(prev, state) {
  if (!state) return null;
  const now = snapshot(state);
  const before = prev || {
    status: "idle",
    phase: "none",
    ruined: 0,
    settleN: 0,
    baseN: 0,
    developN: 0,
    cardOn: false,
  };

  if (
    now.status === "playing" &&
    now.phase === "place" &&
    (before.status !== "playing" || before.phase !== "place")
  ) {
    return { type: "place" };
  }

  if (before.phase !== "reveal" && now.phase === "reveal") {
    return { type: "reveal", grade: now.grade || "early", score: now.score };
  }
  if (before.status !== "over" && now.status === "over" && before.phase !== "reveal") {
    return { type: "reveal", grade: now.grade || "early", score: now.score };
  }

  if (now.ruined > (Number(before.ruined) || 0)) return { type: "ruined" };
  if (now.settleN > (Number(before.settleN) || 0)) return { type: "paper" };
  if (now.baseN > (Number(before.baseN) || 0)) return { type: "expose" };
  if (now.developN > (Number(before.developN) || 0)) return { type: "develop" };
  if (!before.cardOn && now.cardOn) return { type: "cardOn" };
  if (before.cardOn && !now.cardOn) return { type: "cardOff" };

  return null;
}

export function createSfx() {
  return {
    prev: null,
    muted: loadMuted(),
    ctx: null,
    master: null,
    compressor: null,
    noiseBuf: null,
    lampOsc: null,
    lampGain: null,
    lastHeightAt: 0,
  };
}

export function resetSfx(sfx) {
  if (!sfx) return;
  sfx.prev = null;
  sfx.lastHeightAt = 0;
  stopLoops(sfx, true);
}

function applyMuteGain(sfx, now) {
  if (!sfx?.master || !sfx.ctx) return;
  const g = sfx.master.gain;
  const t = now ?? sfx.ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(sfx.muted ? 0 : MASTER_GAIN, t + 0.03);
}

export function setMuted(sfx, muted, storage = globalThis.localStorage) {
  if (!sfx) return;
  sfx.muted = !!muted;
  writeMuted(sfx.muted, storage);
  applyMuteGain(sfx);
}

export function isMuted(sfx) {
  return !!sfx?.muted;
}

/** 最初の操作で AudioContext を作り、iOS 向けに resume する。 */
export function unlockSfx(sfx) {
  if (!sfx) return;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  try {
    if (!sfx.ctx) {
      const ctx = new AC();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 12;
      compressor.ratio.value = 2.8;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;
      const master = ctx.createGain();
      master.gain.value = sfx.muted ? 0 : MASTER_GAIN;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      sfx.ctx = ctx;
      sfx.master = master;
      sfx.compressor = compressor;
    }
    if (sfx.ctx.state === "suspended") {
      const p = sfx.ctx.resume();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  } catch {
    /* AudioContext unavailable */
  }
}

function noiseBuffer(sfx) {
  if (sfx.noiseBuf) return sfx.noiseBuf;
  const ctx = sfx.ctx;
  const len = Math.floor(ctx.sampleRate * 1.3);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.82 + white * 0.18;
    data[i] = last;
  }
  sfx.noiseBuf = buf;
  return buf;
}

function playTone(ctx, dest, { freq, type = "sine", t0, dur, peak, attack = 0.012, endFreq }) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq !== freq) {
    osc.frequency.linearRampToValueAtTime(endFreq, t0 + dur);
  }
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(g);
  g.connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function playNoiseBurst(sfx, { t0, dur, peak, hp = 400, lp = 1800, attack = 0.008 }) {
  const ctx = sfx.ctx;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(sfx);
  const hip = ctx.createBiquadFilter();
  hip.type = "highpass";
  hip.frequency.value = hp;
  const lop = ctx.createBiquadFilter();
  lop.type = "lowpass";
  lop.frequency.value = lp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(hip);
  hip.connect(lop);
  lop.connect(g);
  g.connect(sfx.master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

function hashSeed(s) {
  const str = String(s || "");
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seedShift(seed) {
  return (hashSeed(seed) % 17) / 17;
}

function playPlace(sfx, seed) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  const shift = seedShift(seed);
  playNoiseBurst(sfx, { t0, dur: 0.12, peak: 0.12, hp: 500, lp: 2200, attack: 0.006 });
  playTone(ctx, sfx.master, { freq: 210 + shift * 20, type: "triangle", t0, dur: 0.1, peak: 0.05, attack: 0.008 });
}

function playPaper(sfx, seed) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  const shift = seedShift(seed);
  playNoiseBurst(sfx, { t0, dur: 0.09, peak: 0.16, hp: 700, lp: 2600, attack: 0.004 });
  playTone(ctx, sfx.master, {
    freq: 320 + shift * 30,
    type: "triangle",
    t0,
    dur: 0.08,
    peak: 0.07,
    attack: 0.005,
    endFreq: 260 + shift * 20,
  });
}

function playCard(sfx, on) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  playNoiseBurst(sfx, {
    t0,
    dur: on ? 0.07 : 0.055,
    peak: on ? 0.11 : 0.08,
    hp: 900,
    lp: 3200,
    attack: 0.003,
  });
  playTone(ctx, sfx.master, {
    freq: on ? 540 : 460,
    type: "triangle",
    t0,
    dur: 0.06,
    peak: 0.05,
    attack: 0.003,
    endFreq: on ? 480 : 400,
  });
}

function playExpose(sfx) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  playTone(ctx, sfx.master, { freq: 148, type: "sine", t0, dur: 0.09, peak: 0.09, attack: 0.004, endFreq: 132 });
  playNoiseBurst(sfx, { t0, dur: 0.05, peak: 0.05, hp: 200, lp: 900, attack: 0.003 });
}

function playDevelop(sfx) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  playNoiseBurst(sfx, { t0, dur: 0.16, peak: 0.09, hp: 200, lp: 900, attack: 0.02 });
  playTone(ctx, sfx.master, { freq: 196, type: "sine", t0, dur: 0.18, peak: 0.07, attack: 0.02, endFreq: 174 });
}

function playRuined(sfx) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  playTone(ctx, sfx.master, { freq: 98, type: "triangle", t0, dur: 0.16, peak: 0.1, attack: 0.01, endFreq: 72 });
  playNoiseBurst(sfx, { t0, dur: 0.14, peak: 0.08, hp: 80, lp: 500, attack: 0.01 });
}

function playHeightTick(sfx, rate) {
  const ctx = sfx.ctx;
  const now = ctx.currentTime;
  if (now - (sfx.lastHeightAt || 0) < 0.07) return;
  sfx.lastHeightAt = now;
  const peak = 0.025 + 0.05 * rate;
  playTone(ctx, sfx.master, {
    freq: 140 + 40 * rate,
    type: "triangle",
    t0: now,
    dur: 0.05,
    peak,
    attack: 0.006,
    endFreq: 120,
  });
}

function playReveal(sfx, ev) {
  const ctx = sfx.ctx;
  const t0 = ctx.currentTime;
  const grade = ev?.grade || "early";
  // 灯が消えて水が静まる
  playTone(ctx, sfx.master, { freq: 124, type: "sine", t0, dur: 0.22, peak: 0.08, attack: 0.01, endFreq: 90 });
  playNoiseBurst(sfx, { t0: t0 + 0.04, dur: 0.2, peak: 0.06, hp: 180, lp: 800, attack: 0.03 });

  if (grade === "lofty" || grade === "good") {
    const high = grade === "lofty" ? 1 : 0;
    playTone(ctx, sfx.master, {
      freq: 392 + high * 52,
      type: "sine",
      t0: t0 + 0.12,
      dur: 0.42,
      peak: 0.1,
      attack: 0.02,
      endFreq: 392 + high * 52,
    });
    playTone(ctx, sfx.master, {
      freq: 494 + high * 64,
      type: "sine",
      t0: t0 + 0.22,
      dur: 0.38,
      peak: 0.07,
      attack: 0.02,
    });
  } else if (grade === "close") {
    playTone(ctx, sfx.master, { freq: 196, type: "sine", t0: t0 + 0.1, dur: 0.22, peak: 0.08, attack: 0.015 });
  } else {
    playNoiseBurst(sfx, { t0: t0 + 0.08, dur: 0.08, peak: 0.07, hp: 400, lp: 1400, attack: 0.004 });
  }
}

function ensureLoops(sfx) {
  if (sfx.lampOsc || !sfx.ctx || !sfx.master) return;
  const ctx = sfx.ctx;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = 86;
  g.gain.value = 0;
  osc.connect(g);
  g.connect(sfx.master);
  osc.start();
  sfx.lampOsc = osc;
  sfx.lampGain = g;
}

function stopLoops(sfx, immediate) {
  if (!sfx?.lampGain || !sfx.ctx) return;
  const t = sfx.ctx.currentTime;
  const g = sfx.lampGain.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  if (immediate) g.setValueAtTime(0, t);
  else g.linearRampToValueAtTime(0, t + 0.12);
}

function syncLoops(sfx, state) {
  if (!sfx.ctx) return;
  const snap = snapshot(state);
  const playing = snap.status === "playing" && snap.phase === "play" && snap.exposeOn;
  if (!playing) {
    stopLoops(sfx, false);
    return;
  }
  ensureLoops(sfx);
  if (!sfx.lampGain) return;
  const t = sfx.ctx.currentTime;
  const g = sfx.lampGain.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(0.028, t + 0.08);
}

function fire(sfx, ev) {
  if (!ev || !sfx.ctx || !sfx.master) return;
  const seed = sfx.prev?.seed || "";
  if (ev.type === "place") playPlace(sfx, seed);
  else if (ev.type === "paper") playPaper(sfx, seed);
  else if (ev.type === "cardOn") playCard(sfx, true);
  else if (ev.type === "cardOff") playCard(sfx, false);
  else if (ev.type === "expose") playExpose(sfx);
  else if (ev.type === "develop") playDevelop(sfx);
  else if (ev.type === "ruined") playRuined(sfx);
  else if (ev.type === "reveal") playReveal(sfx, ev);
}

export function syncSound(sfx, state) {
  if (!sfx) return;
  const ev = soundEvent(sfx.prev, state);
  const prev = sfx.prev;
  sfx.prev = snapshot(state);
  if (sfx.ctx && ev) fire(sfx, ev);
  if (sfx.ctx) {
    syncLoops(sfx, state);
    const phase = state?.phase;
    if (state?.status === "playing" && phase === "play") {
      const des = Number(state?.left?.heightDes);
      const h = Number(state?.left?.height) || 0;
      const rate = Number.isFinite(des) ? Math.abs(des - h) : 0;
      const moved = Number.isFinite(Number(prev?.height)) ? Math.abs(h - prev.height) : 0;
      if (rate > 0.04 || moved > 0.01) playHeightTick(sfx, clamp(Math.max(rate / 0.5, moved / 0.08), 0, 1));
    }
  }
}
