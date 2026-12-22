import { TM } from './sim/argon'
import { heaterPower, gasSpeed } from './sim/heat'
import { N } from './sim/level'
import type { Sfx } from './sim/host'
import type { Sim } from './sim/state'

/** Web Audio: a hiss that follows the gas, a hum that follows the plasma, crackles while melting, bubbles while boiling, and the effects. */
export class Sound {
  muted = false
  private ac: AudioContext | null = null
  private master!: GainNode
  private hissG!: GainNode
  private humG!: GainNode
  private noiseBuf!: AudioBuffer

  /** Start (or resume) the audio. Browsers only allow it after a user gesture, so call it from input. */
  init() {
    if (this.ac) {
      if (this.ac.state === 'suspended') void this.ac.resume()
      return
    }
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ac = new Ctor()
      this.master = ac.createGain()
      this.master.gain.value = this.muted ? 0 : 0.5
      this.master.connect(ac.destination)
      this.noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
      const d = this.noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const src = ac.createBufferSource()
      src.buffer = this.noiseBuf
      src.loop = true
      const bp = ac.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2500
      bp.Q.value = 0.6
      this.hissG = ac.createGain()
      this.hissG.gain.value = 0
      src.connect(bp).connect(this.hissG).connect(this.master)
      src.start()
      const hum = ac.createOscillator()
      hum.type = 'sawtooth'
      hum.frequency.value = 95
      const lp = ac.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 500
      this.humG = ac.createGain()
      this.humG.gain.value = 0
      hum.connect(lp).connect(this.humG).connect(this.master)
      hum.start()
      this.ac = ac
    } catch {
      this.ac = null
    }
  }

  /** A steady low hum, `level` 0 to 1 (eased): the neon sign of Matter 2's finale. Matter 1 never calls it. */
  drone(level: number) {
    if (this.ac && this.humG) this.humG.gain.value += (level * 0.07 - this.humG.gain.value) * 0.04
  }

  /** The burst into the electron cloud at the end of Matter 2's dive: a rush of air that sweeps up, and a low thump under it. */
  whoosh() {
    const ac = this.ac
    if (!ac || this.muted) return
    const t = ac.currentTime, s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = this.noiseBuf
    bp.type = 'bandpass'
    bp.Q.value = 0.9
    bp.frequency.setValueAtTime(260, t)
    bp.frequency.exponentialRampToValueAtTime(5200, t + 0.7)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.45)
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5)
    s.connect(bp).connect(g).connect(this.master)
    s.start(t, Math.random(), 1.6)
    this.tone(95, 0.9, 'sine', 0.22, 0.4, 0.35)
  }

  toggleMute() {
    this.init()
    this.muted = !this.muted
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5
    return this.muted
  }

  close() {
    void this.ac?.close()
    this.ac = null
  }

  private tone(f: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, delay = 0) {
    const ac = this.ac
    if (!ac) return
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  private crack(vol = 0.12) {
    const ac = this.ac
    if (!ac) return
    const s = ac.createBufferSource()
    s.buffer = this.noiseBuf
    const hp = ac.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3000
    const g = ac.createGain(), t = ac.currentTime
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04)
    s.connect(hp).connect(g).connect(this.master)
    s.start(t, Math.random(), 0.05)
  }

  readonly sfx: Sfx = {
    hit: () => this.tone(140, 0.3, 'square', 0.18, 0.4),
    click: () => this.tone(1200, 0.05, 'square', 0.08),
    autoOff: (d) => {
      this.tone(1200, 0.05, 'square', 0.08, 0, d)
      this.tone(620, 0.32, 'triangle', 0.13, 0.35, d + 0.04)
    },
    moment: () => [660, 990].forEach((f, k) => this.tone(f, 0.45, 'sine', 0.09, 1, k * 0.09)),
    chip: () => this.tone(880, 0.15, 'sine', 0.05),
    jump: () => this.tone(380, 0.12, 'sine', 0.08, 1.8),
    win: () => [523, 659, 784, 1047].forEach((f, k) => this.tone(f, 0.35, 'triangle', 0.15, 0, k * 0.12)),
    door: () => [392, 523].forEach((f, k) => this.tone(f, 0.5, 'triangle', 0.15, 0, k * 0.15)),
  }

  /** the continuous sounds, every frame */
  ambience(s: Sim, dt: number, x: number) {
    if (!this.ac) return
    const h = heaterPower(s)
    const melting = h && s.T === TM && s.melt > 0 && s.melt < 1, boiling = h && s.boil > 0 && s.boil < 1
    if (melting && Math.random() < dt * 14) this.crack()
    if (boiling && Math.random() < dt * 10) this.tone(250 + Math.random() * 450, 0.12, 'sine', 0.07, 1.7)
    this.hissG.gain.value += ((s.nGas / N) * 0.06 * Math.min(1, gasSpeed(s) / 7) - this.hissG.gain.value) * Math.min(1, dt * 3)
    this.humG.gain.value += (Math.min(0.1, x * 0.15) - this.humG.gain.value) * Math.min(1, dt * 3)
  }
}
