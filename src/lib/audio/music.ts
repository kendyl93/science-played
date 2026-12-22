import { CrossfadeLoop, fadeCurve } from './crossfade'
import { LOOP_FADE, MUSIC, MUSIC_FADE_IN, musicUrl, SWAP_FADE, type TrackId } from './catalog'

/** What the music player needs from the kit. */
export interface MusicHost {
  ctx(): AudioContext | null
  bus(): GainNode | null
  createAudio(): HTMLAudioElement | null
  /** a rising clock in seconds */
  now(): number
  muted(): boolean
  log(msg: string): void
}

interface Voice {
  el: HTMLAudioElement
  g: GainNode
}

interface Track {
  id: TrackId
  voices: [Voice, Voice]
  loop: CrossfadeLoop
  /** the track's own level: its fade in, its fade out, and the music level */
  g: GainNode
  /** playing (or waiting to be), not yet faded out */
  live: boolean
}

/**
 * The music: one long recording at a time, streamed (never decoded whole: 7 minutes of stereo would be 150 MB of samples),
 * looped with a crossfade, and swapped for another track with a crossfade. Nothing is fetched until a track is asked for, and
 * a track asked for before the first tap waits for the audio to start (`attach`). Elements go through gain nodes because iOS
 * ignores `volume` on them.
 */
export class MusicPlayer {
  private tracks = new Map<TrackId, Track>()
  private request: { id: TrackId; fadeIn: number } | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private paused = false
  /** the track on air, for scripted checks */
  current: TrackId | null = null

  constructor(private readonly host: MusicHost) {}

  /** the audio has started (the first tap): start whatever was asked for */
  attach() {
    if (this.request) this.start(this.request.id, this.request.fadeIn)
  }

  /** Play a track from its start, fading in. Before the audio has started this is remembered and happens at the first tap. */
  play(id: TrackId, fadeIn = MUSIC_FADE_IN) {
    this.request = { id, fadeIn }
    if (this.host.ctx()) this.start(id, fadeIn)
  }

  /** Begin fetching a track so a later `crossfadeTo` starts at once. Needs the audio started. */
  prime(id: TrackId) {
    if (this.host.ctx()) this.ensure(id)
  }

  /** Fade the track on air out and another in over `secs`, the new one from its start. */
  crossfadeTo(id: TrackId, secs = SWAP_FADE) {
    this.request = { id, fadeIn: secs }
    const ac = this.host.ctx()
    if (!ac) return
    for (const t of this.tracks.values()) if (t.live && t.id !== id) this.fadeOut(t, secs)
    this.start(id, secs)
  }

  /** Fade out and stop everything; a later `play` starts again. */
  stop(secs = 1.2) {
    this.request = null
    for (const t of this.tracks.values()) if (t.live) this.fadeOut(t, secs)
    this.current = null
  }

  /** mute, a hidden tab */
  pause() {
    this.paused = true
    for (const t of this.tracks.values()) for (const v of t.voices) v.el.pause()
  }

  resume() {
    if (!this.paused) return
    this.paused = false
    for (const t of this.tracks.values()) {
      if (!t.live) continue
      const v = t.voices[t.loop.main]
      void v.el.play().catch(() => undefined)
      if (t.loop.fading) void t.voices[t.loop.main === 0 ? 1 : 0].el.play().catch(() => undefined)
    }
  }

  private ensure(id: TrackId): Track | null {
    const ac = this.host.ctx(), bus = this.host.bus()
    if (!ac || !bus) return null
    const have = this.tracks.get(id)
    if (have) return have
    const make = (): Voice | null => {
      const el = this.host.createAudio()
      if (!el) return null
      el.src = musicUrl(id)
      el.preload = 'auto'
      el.loop = false
      const g = ac.createGain()
      g.gain.value = 1
      ac.createMediaElementSource(el).connect(g)
      return { el, g }
    }
    const a = make(), b = make()
    if (!a || !b) return null
    const g = ac.createGain()
    g.gain.value = 0
    a.g.connect(g)
    b.g.connect(g)
    g.connect(bus)
    b.g.gain.value = 0
    const track: Track = { id, voices: [a, b], loop: new CrossfadeLoop(0, LOOP_FADE), g, live: false }
    this.tracks.set(id, track)
    return track
  }

  private start(id: TrackId, fadeIn: number) {
    const ac = this.host.ctx()
    const t = this.ensure(id)
    if (!ac || !t || t.live) return
    t.live = true
    this.current = id
    const now = ac.currentTime
    t.g.gain.cancelScheduledValues(now)
    t.g.gain.setValueAtTime(0, now)
    t.g.gain.setValueCurveAtTime(fadeCurve(48, 'in', MUSIC[id].level), now, Math.max(0.1, fadeIn))
    const main = t.voices[t.loop.main]
    main.el.currentTime = 0
    if (!this.paused && !this.host.muted()) void main.el.play().catch((e) => this.host.log('music play blocked: ' + e))
    else this.paused = true
    this.run()
    this.host.log('music start ' + id)
  }

  private fadeOut(t: Track, secs: number) {
    const ac = this.host.ctx()
    if (!ac) return
    t.live = false
    const now = ac.currentTime
    t.g.gain.cancelScheduledValues(now)
    t.g.gain.setValueCurveAtTime(fadeCurve(48, 'out', MUSIC[t.id].level), now, Math.max(0.1, secs))
    setTimeout(() => {
      if (t.live) return
      for (const v of t.voices) v.el.pause()
      t.loop = new CrossfadeLoop(0, LOOP_FADE)
    }, secs * 1000 + 300)
  }

  private run() {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 200)
  }

  private tick() {
    const ac = this.host.ctx()
    if (!ac) return
    let any = false
    for (const t of this.tracks.values()) {
      if (!t.live) continue
      any = true
      if (this.paused) continue
      const main = t.voices[t.loop.main], other = t.voices[t.loop.main === 0 ? 1 : 0]
      if (Number.isFinite(main.el.duration) && main.el.duration > 0) t.loop.duration = main.el.duration
      const r = t.loop.tick(main.el.currentTime, this.host.now())
      if (r.start) {
        // the seam: the other copy starts from 0 while this one fades out, over the same seconds
        const now = ac.currentTime
        other.el.currentTime = 0
        void other.el.play().catch(() => undefined)
        main.g.gain.cancelScheduledValues(now)
        other.g.gain.cancelScheduledValues(now)
        main.g.gain.setValueCurveAtTime(fadeCurve(48, 'out'), now, t.loop.fade)
        other.g.gain.setValueCurveAtTime(fadeCurve(48, 'in'), now, t.loop.fade)
        this.host.log('music loop ' + t.id)
      } else if (r.swapped) {
        main.el.pause()
        main.g.gain.cancelScheduledValues(ac.currentTime)
        main.g.gain.value = 0
        other.g.gain.cancelScheduledValues(ac.currentTime)
        other.g.gain.value = 1
      }
    }
    if (!any && this.timer) {
      clearInterval(this.timer)
      this.timer = undefined
    }
  }

  dispose() {
    clearInterval(this.timer)
    this.timer = undefined
    for (const t of this.tracks.values()) for (const v of t.voices) {
      v.el.pause()
      v.el.removeAttribute('src')
      v.el.load()
    }
    this.tracks.clear()
    this.request = null
    this.current = null
  }
}
