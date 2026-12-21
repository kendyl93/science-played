/**
 * A full-screen veil that lives above the router, so it can cover a screen change. The map's dive ends with it
 * fully up; the planet view starts under it and clears it as the camera comes down. Nothing re-renders when it
 * moves: the frame loops call `set` every frame and it writes straight to the element.
 */
export type VeilTone = 'haze' | 'dark'

let el: HTMLElement | null = null
let level = 0
let tone: VeilTone = 'dark'

function paint(ms: number) {
  if (!el) return
  el.dataset.tone = tone
  el.style.transition = ms > 0 ? `opacity ${ms}ms ease` : 'none'
  el.style.opacity = String(level)
}

export const veil = {
  attach(element: HTMLElement | null) {
    el = element
    paint(0)
  },
  /** opacity 0..1; `ms` > 0 fades there (use 0 when calling every frame) */
  set(opacity: number, opts: { tone?: VeilTone; ms?: number } = {}) {
    level = Math.min(1, Math.max(0, opacity))
    if (opts.tone) tone = opts.tone
    paint(opts.ms ?? 0)
  },
  get level() {
    return level
  },
}
