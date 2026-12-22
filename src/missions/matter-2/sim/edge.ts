import type { Vec3 } from './atom'

/** What the soft pointer does this frame. */
export interface EdgePointer {
  /** the target is in sight: draw a ring on it (x, y) and no arrow; otherwise the arrow sits at the screen's edge, turned toward it */
  onScreen: boolean
  x: number
  y: number
  /** radians, screen axes (0 points right, a quarter turn points down), for the arrow */
  angle: number
}

export interface EdgeView {
  w: number
  h: number
  /** tan of half the vertical field of view */
  tanH: number
}

/** how far in from each side of the screen the arrow stays (CSS pixels), so it clears the readout and the controls */
export interface EdgeInsets {
  l: number
  r: number
  t: number
  b: number
}

/** the insets for a window: a margin at the sides, room for the readout on top and the controls below */
export const insetsFor = (w: number, h: number): EdgeInsets => ({ l: 34, r: 34, t: Math.max(96, h * 0.17), b: Math.max(120, h * 0.21) + (w < 700 ? 40 : 0) })

/**
 * Where to draw the pointer for a target. `v` is the target in camera space (x right, y up, a point in front has z < 0).
 * In sight and clear of the insets: a ring on the target. Otherwise an arrow at the edge of the inset rectangle, on the line from the
 * middle of the screen toward the target (for a target behind the camera, toward the side it is on, so turning that way finds it).
 */
export function edgePointer(v: Vec3, view: EdgeView, ins: EdgeInsets = insetsFor(view.w, view.h)): EdgePointer {
  const { w, h, tanH } = view, aspect = w / h
  const cx = w / 2, cy = h / 2
  const front = v[2] < -0.05
  let sx = 0, sy = 0, dx: number, dy: number
  if (front) {
    sx = cx + (v[0] / (-v[2] * tanH * aspect)) * cx
    sy = cy - (v[1] / (-v[2] * tanH)) * cy
    dx = sx - cx
    dy = sy - cy
    if (sx >= ins.l && sx <= w - ins.r && sy >= ins.t && sy <= h - ins.b) return { onScreen: true, x: sx, y: sy, angle: 0 }
  } else {
    dx = v[0]
    dy = -v[1]
    // straight behind: say down, the way a player's eye goes to look back
    if (Math.hypot(dx, dy) < 1e-4) dy = 1
  }
  // along (dx, dy) from the centre to the edge of the inset rectangle
  const hx = dx === 0 ? Infinity : (dx > 0 ? w - ins.r - cx : cx - ins.l) / Math.abs(dx)
  const hy = dy === 0 ? Infinity : (dy > 0 ? h - ins.b - cy : cy - ins.t) / Math.abs(dy)
  const t = Math.min(hx, hy)
  return { onScreen: false, x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) }
}
