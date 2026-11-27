/** 暗室の覆い: 左手は高さの溝を上下、右手は盤の上をなぞって置く。 */
import * as C from "../engine/constants.mjs";
import {
  drawTravelGuide,
  guideNow,
  pathCircle,
  pathLine,
  prefersReducedMotion,
} from "./motion-guide.mjs";

const GROOVE_CX = C.GROOVE_CX ?? C.HEIGHT_CX ?? 188;
const GROOVE_Y0 = C.GROOVE_Y0 ?? 220;
const GROOVE_Y1 = C.GROOVE_Y1 ?? 380;
const BOARD_CX = C.BOARD_CX ?? C.PAD_CX ?? 656;
const BOARD_CY = C.BOARD_CY ?? C.PAD_CY ?? 260;
const BOARD_W = C.BOARD_W ?? C.PAD_W ?? 200;
const BOARD_H = C.BOARD_H ?? C.PAD_H ?? 128;

export function drawMotionGuides(ctx, view, state) {
  if (state?.status !== "playing") return;
  if (state.phase === "reveal") return;
  const reduced = prefersReducedMotion();
  const t = guideNow();
  if (state.hintLeft !== false) {
    drawTravelGuide(ctx, view, pathLine(GROOVE_CX, GROOVE_Y1 - 8, GROOVE_CX, GROOVE_Y0 + 8, 16), t, {
      period: 2.4,
      loop: "pingpong",
      reduced,
      alpha: 0.5,
    });
  }
  if (state.hintRight !== false) {
    const pts = pathCircle(BOARD_CX, BOARD_CY, Math.max(36, BOARD_W * 0.28), Math.max(24, BOARD_H * 0.28), 40, -0.4, Math.PI * 2);
    drawTravelGuide(ctx, view, pts, t, { period: 3.2, loop: "cycle", reduced, alpha: 0.46, thumbR: 16 });
  }
}
