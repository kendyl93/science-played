/**
 * Two small sounds for the planet view: a star landing (a bell that climbs with each star) and a lock breaking
 * (a crack and a bright chord). Web Audio, no files. Browsers only start audio after a gesture; the screen calls
 * `init` from a tap, and a sound asked for before then is simply skipped.
 */
export function createPlanetSfx(): { init(): void; star(n: number): void; unlock(): void; dispose(): void } {
  let ac: AudioContext | null = null
  let master: GainNode | null = null

  function init() {
    if (ac) {
      if (ac.state === 'suspended') void ac.resume()
      return
    }
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ac = new Ctor()
      master = ac.createGain()
      master.gain.value = 0.35
      master.connect(ac.destination)
    } catch {
      ac = null
    }
  }

  function tone(freq: number, at: number, len: number, gain: number, type: OscillatorType = 'sine') {
    if (!ac || !master || ac.state !== 'running') return
    const o = ac.createOscillator(), g = ac.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, ac.currentTime + at)
    g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + at + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + len)
    o.connect(g).connect(master)
    o.start(ac.currentTime + at)
    o.stop(ac.currentTime + at + len + 0.05)
  }

  return {
    init,
    star(n) {
      const f = 660 * Math.pow(2, (Math.max(1, Math.min(3, n)) - 1) * (4 / 12))
      tone(f, 0, 0.7, 0.5)
      tone(f * 2, 0, 0.5, 0.18)
      tone(f * 3.01, 0, 0.25, 0.08)
    },
    unlock() {
      if (!ac || !master || ac.state !== 'running') return
      // a short noise crack
      const len = Math.floor(ac.sampleRate * 0.22)
      const buf = ac.createBuffer(1, len, ac.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
      const src = ac.createBufferSource()
      src.buffer = buf
      const hp = ac.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 1400
      const g = ac.createGain()
      g.gain.value = 0.6
      src.connect(hp).connect(g).connect(master)
      src.start()
      for (const [f, at] of [[523.25, 0.08], [659.25, 0.14], [783.99, 0.2], [1046.5, 0.26]] as const) tone(f, at, 0.9, 0.22, 'triangle')
    },
    dispose() {
      void ac?.close()
      ac = null
    },
  }
}
