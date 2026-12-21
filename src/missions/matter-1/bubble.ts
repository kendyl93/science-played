import { TM } from './sim/argon'

export type ModelState = 'solid' | 'melting' | 'liquid' | 'boiling' | 'gas' | 'plasma'

/**
 * Draws a state's particle model in a circle: the zoom bubble and the before → after pictures on a
 * state-change card. `tt` is animation time, `Tk` the temperature (solids vibrate harder as they warm).
 * Returns the bubble's caption.
 */
export function drawModel(g: CanvasRenderingContext2D, st: ModelState, tt: number, Tk: number) {
  const s = 300, c = s / 2, k = g.canvas.width / s
  g.setTransform(k, 0, 0, k, 0, 0)
  g.clearRect(0, 0, s, s)
  g.save()
  g.beginPath()
  g.arc(c, c, c, 0, 6.283)
  g.clip()
  const bgr = g.createRadialGradient(c, c * 0.8, 10, c, c, c)
  bgr.addColorStop(0, '#0b2a38')
  bgr.addColorStop(1, '#020a12')
  g.fillStyle = bgr
  g.fillRect(0, 0, s, s)
  const atom = (ax: number, ay: number, colr: string, r = 26) => {
    g.shadowColor = colr
    g.shadowBlur = 22
    g.fillStyle = colr
    g.beginPath()
    g.arc(ax, ay, r, 0, 6.283)
    g.fill()
    g.shadowBlur = 0
    g.fillStyle = 'rgba(255,255,255,.4)'
    g.beginPath()
    g.arc(ax - r * 0.3, ay - r * 0.3, r * 0.35, 0, 6.283)
    g.fill()
  }
  const bond = (x1: number, y1: number, x2: number, y2: number, w: number, colr: string) => {
    g.strokeStyle = colr
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
  }
  let cap = ''
  if (st === 'solid' || st === 'melting') {
    const amp = st === 'melting' ? 9 : 2 + 4 * Math.sqrt(Math.min(Tk, TM) / TM), P: [number, number][] = []
    for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) P.push([c + (gx - 1) * 82 + Math.sin(tt * 19 + gx * 3 + gy) * amp, c + (gy - 1) * 82 + Math.cos(tt * 23 + gy * 5 + gx) * amp])
    for (let k = 0; k < 9; k++) {
      const [ax, ay] = P[k]
      if (k % 3 < 2 && !(st === 'melting' && Math.sin(tt * 3 + k) > 0.3)) bond(ax, ay, P[k + 1][0], P[k + 1][1], 6, 'rgba(120,255,170,.6)')
      if (k < 6 && !(st === 'melting' && Math.cos(tt * 2.6 + k) > 0.3)) bond(ax, ay, P[k + 3][0], P[k + 3][1], 6, 'rgba(120,255,170,.6)')
    }
    P.forEach(([ax, ay]) => atom(ax, ay, '#4ef08a'))
    cap = st === 'melting' ? 'Up close: bonds are breaking' : 'Up close: atoms locked by bonds'
  } else if (st === 'liquid' || st === 'boiling') {
    const P: [number, number][] = []
    for (let k = 0; k < 7; k++) P.push([c + Math.sin(tt * 0.9 + k * 2.1) * 80, c + Math.cos(tt * 0.7 + k * 1.3) * 80])
    for (let i = 0; i < 7; i++)
      for (let j = i + 1; j < 7; j++) {
        const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1])
        if (d < 75) bond(P[i][0], P[i][1], P[j][0], P[j][1], 4, 'rgba(255,214,90,.7)')
      }
    P.forEach(([ax, ay]) => atom(ax, ay, '#ffd23a'))
    if (st === 'boiling') {
      const u = (tt * 0.6) % 1
      atom(c + 30, c - 40 - u * 140, '#ff4a4a')
    }
    cap = st === 'boiling' ? 'Up close: atoms escape as gas' : 'Up close: weak bonds break and re-form'
  } else if (st === 'gas') {
    for (let k = 0; k < 2; k++) {
      const u = (tt * 0.5 + k * 0.5) % 1
      const ax = -30 + u * (s + 60), ay = c + (k ? 60 : -50) + Math.sin(u * 6) * 10
      atom(ax, ay, '#ff4a4a')
      g.fillStyle = '#ff4a4a'
      g.fillRect(ax - 70, ay - 2, 30, 4)
    }
    cap = 'Up close: atoms fly free, no bonds'
  } else {
    atom(c - 20, c + 10, '#ff5ac8', 34)
    g.fillStyle = '#fff'
    g.font = '700 40px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('+', c - 20, c + 12)
    const u = (tt * 0.45) % 1, ex = c - 20 + Math.cos(u * 9) * (40 + u * 110), ey = c + 10 + Math.sin(u * 9) * (40 + u * 110)
    atom(ex, ey, '#9fe8ff', 13)
    g.fillStyle = '#04121c'
    g.font = '700 22px sans-serif'
    g.fillText('−', ex, ey + 1)
    cap = 'Up close: an electron torn off its atom'
  }
  g.restore()
  return cap
}
