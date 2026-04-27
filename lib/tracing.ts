// Orientation-locked trace projection.
//
// We store each trace point as (yaw, pitch) — the device orientation at the
// moment of drawing. When rendering, we re-project those angles into screen
// space relative to the *current* orientation. Result: as the player pans
// their phone, lines they've already drawn stay roughly anchored in the
// world rather than smearing across the screen.
//
// This is an approximation. We treat the camera as a rectilinear projection
// with a fixed assumed FOV. Good enough for the prototype's "stand still and
// pan" ritual; falls apart if the player walks.

import type { OutlinePoint } from "./types";

/** Approx horizontal FOV of a typical rear phone camera in degrees. */
const ASSUMED_HFOV_DEG = 65;

/** Shortest signed angular delta in degrees, accounting for wraparound. */
export function shortestAngleDelta(target: number, current: number): number {
  let d = target - current;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Project a (yaw, pitch) point to screen coordinates given current orientation.
 * Returns null if the point is outside the visible cone (so we can skip
 * drawing offscreen segments cleanly).
 */
export function projectToScreen(
  point: OutlinePoint,
  currentYaw: number,
  currentPitch: number,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number; visible: boolean } {
  const pxPerDeg = viewportWidth / ASSUMED_HFOV_DEG;

  const dYaw = shortestAngleDelta(point.yaw, currentYaw);
  const dPitch = point.pitch - currentPitch;

  const x = viewportWidth / 2 + dYaw * pxPerDeg;
  // Pitch up = screen up = lower y value.
  const y = viewportHeight / 2 - dPitch * pxPerDeg;

  // Generous off-screen buffer so lines don't pop at the edges.
  const buffer = 200;
  const visible =
    x > -buffer &&
    x < viewportWidth + buffer &&
    y > -buffer &&
    y < viewportHeight + buffer;

  return { x, y, visible };
}

/**
 * Inverse: capture the yaw/pitch that a screen-space draw point corresponds to,
 * given the current device orientation.
 */
export function screenToWorld(
  screenX: number,
  screenY: number,
  currentYaw: number,
  currentPitch: number,
  viewportWidth: number,
  viewportHeight: number
): OutlinePoint {
  const pxPerDeg = viewportWidth / ASSUMED_HFOV_DEG;

  const dYaw = (screenX - viewportWidth / 2) / pxPerDeg;
  const dPitch = -(screenY - viewportHeight / 2) / pxPerDeg;

  let yaw = currentYaw + dYaw;
  // Normalize to [0, 360)
  yaw = ((yaw % 360) + 360) % 360;
  const pitch = currentPitch + dPitch;

  return { yaw, pitch };
}

/**
 * Distance in degrees between two orientation points, ignoring screen scale.
 * Used for "trace closed" detection (player returned to start point).
 */
export function angularDistanceDeg(
  a: OutlinePoint,
  b: OutlinePoint
): number {
  const dy = shortestAngleDelta(a.yaw, b.yaw);
  const dp = a.pitch - b.pitch;
  return Math.sqrt(dy * dy + dp * dp);
}

/**
 * Convert a sequence of OutlinePoints into a normalized SVG path (0-1 space)
 * for sending to the image API as a shape hint.
 */
export function outlineToSvgPath(points: OutlinePoint[]): string {
  if (points.length === 0) return "";

  // Find bounding box of yaw/pitch
  let minYaw = Infinity,
    maxYaw = -Infinity,
    minPitch = Infinity,
    maxPitch = -Infinity;
  for (const p of points) {
    if (p.yaw < minYaw) minYaw = p.yaw;
    if (p.yaw > maxYaw) maxYaw = p.yaw;
    if (p.pitch < minPitch) minPitch = p.pitch;
    if (p.pitch > maxPitch) maxPitch = p.pitch;
  }
  const yawRange = Math.max(maxYaw - minYaw, 1);
  const pitchRange = Math.max(maxPitch - minPitch, 1);

  const parts = points.map((p, i) => {
    const x = ((p.yaw - minYaw) / yawRange).toFixed(3);
    const y = (1 - (p.pitch - minPitch) / pitchRange).toFixed(3);
    return `${i === 0 ? "M" : "L"}${x},${y}`;
  });
  return parts.join(" ") + " Z";
}
