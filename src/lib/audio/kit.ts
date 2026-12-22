import { createStore, type Store } from '../store'
import { AMBIENT, AMBIENT_FADE, GROUPS, SOUNDS, sfxUrl, type AmbientId, type FileId, type GroupId, type SoundId } from './catalog'
import { copyStart, fadeCurve } from './crossfade'
import { MusicPlayer } from './music'
import { loadMuted, saveMuted, type PrefStorage } from './prefs'

/** what the kit takes from the browser; a test passes fakes */
export interface KitEnv {
  createContext(): AudioContext | null
  createAudio(): HTMLAudioElement | null
  fetchBytes(url: string): Promise<ArrayBuffer>
  storage: PrefStorage | null
  /** milliseconds */
  now(): number
}

/** one request for a sound, kept for scripted checks (`window.__sound.cues` with `?debug`) */
export interface Cue {
  id: string
  at: number
  gain: number
  rate: number
  /** it reached the speakers' queue: audio started, not muted, file decoded */
  heard: boolean
  note?: string
}

export interface PlayOptions {
  /** multiplies the cue's own level */
  gain?: number
  /** multiplies the cue's own pitch */
  rate?: number
  /** seconds from now */
  delay?: number
}

const LOG_MAX = 600
/** the same cue within this many milliseconds of itself is dropped, so a busy frame cannot stack copies */
const MIN_GAP_MS = 35
/** a cue asked for while its file was still decoding plays when it is ready, if it is not older than this */
const PENDING_MS = 900

/**
 * The shared sound kit: recorded effects and music, one mute for both. It creates the audio on the first tap (`init`),
 * fetches a screen's files when it asks (`want`), plays cues by name (`play`), runs steady loops whose level the screen
 * drives (`ambient`), and owns the music (`music`). Everything it is asked to play is logged first, so a check can see
 * the request even with no speakers.
 */
export class SoundKit {
  readonly music: MusicPlayer
  /** true while sound is off; read it with `useStore` for a toggle */
  readonly mutedStore: Store<boolean>
  readonly cues: Cue[] = []
  private ac: AudioContext | null = null
  private master: GainNode | null = null
  private sfxBus: GainNode | null = null
  private musicBus: GainNode | null = null
  private readonly buffers = new Map<FileId, AudioBuffer>()
  private readonly bytes = new Map<FileId, Promise<ArrayBuffer | null>>()
  private readonly decoding = new Set<FileId>()
  private readonly last = new Map<string, number>()
  private readonly pending: { id: SoundId; opts: PlayOptions; at: number }[] = []
  private readonly loops = new Map<AmbientId, AmbientVoice>()
  private lastLog = ''

  constructor(private readonly env: KitEnv) {
    this.mutedStore = createStore(loadMuted(env.storage))
    this.music = new MusicPlayer({
      ctx: () => this.ac,
      bus: () => this.musicBus,
      createAudio: () => env.createAudio(),
      now: () => env.now() / 1000,
      muted: () => this.muted,
      log: (m) => this.note(m),
    })
  }

  get muted() {
    return this.mutedStore.get()
  }

  /** the audio is running: started by a tap and not suspended */
  get running() {
    return !!this.ac && this.ac.state === 'running'
  }

  /** the audio exists (a tap has happened), though it may be suspended */
  get started() {
    return !!this.ac
  }

  setMuted(m: boolean) {
    this.mutedStore.set(m)
    saveMuted(this.env.storage, m)
    if (this.master && this.ac) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ac.currentTime, 0.03)
    if (m) this.music.pause()
    else this.music.resume()
    this.note(m ? 'sound off' : 'sound on')
  }

  toggleMuted() {
    this.setMuted(!this.muted)
    return this.muted
  }

  /**
   * Start (or wake) the audio. Call it from a tap or a key press: browsers, iOS above all, only allow it inside one.
   * Safe to call on every input.
   */
  init() {
    if (!this.ac) {
      const ac = this.env.createContext()
      if (!ac) return
      this.ac = ac
      this.master = ac.createGain()
      this.master.gain.value = this.muted ? 0 : 1
      this.master.connect(ac.destination)
      this.sfxBus = ac.createGain()
      this.sfxBus.connect(this.master)
      this.musicBus = ac.createGain()
      this.musicBus.connect(this.master)
      // iOS opens the audio for the page once a sound has played inside a tap: a silent one-sample buffer does it
      const s = ac.createBufferSource()
      s.buffer = ac.createBuffer(1, 1, 22050)
      s.connect(ac.destination)
      s.start(0)
      this.decodeWanted()
      this.music.attach()
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility)
    }
    if (this.ac.state !== 'running') void this.ac.resume().catch(() => undefined)
  }

  private readonly onVisibility = () => {
    if (!this.ac) return
    if (document.hidden) {
      void this.ac.suspend().catch(() => undefined)
      this.music.pause()
    } else {
      void this.ac.resume().catch(() => undefined)
      if (!this.muted) this.music.resume()
    }
  }

  /** fetch a group's files now (no tap needed); they are decoded as soon as the audio exists */
  want(group: GroupId | readonly FileId[]) {
    const files = typeof group === 'string' ? GROUPS[group] : group
    for (const f of files) {
      if (!this.bytes.has(f)) this.bytes.set(f, this.env.fetchBytes(sfxUrl(f)).catch(() => null))
    }
    this.decodeWanted()
  }

  private decodeWanted() {
    const ac = this.ac
    if (!ac) return
    for (const [file, p] of this.bytes) {
      if (this.buffers.has(file) || this.decoding.has(file)) continue
      this.decoding.add(file)
      void p
        .then((ab) => (ab ? ac.decodeAudioData(ab) : null))
        .then((buf) => {
          if (buf) {
            this.buffers.set(file, buf)
            this.flushPending()
            this.loops.forEach((l) => l.ready())
          }
        })
        .catch(() => this.note('could not decode ' + file))
        .finally(() => this.decoding.delete(file))
    }
  }

  private flushPending() {
    const now = this.env.now()
    const todo = this.pending.splice(0)
    for (const p of todo) {
      if (now - p.at > PENDING_MS) continue
      if (this.buffers.has(SOUNDS[p.id].file)) this.fire(p.id, p.opts, true)
      else this.pending.push(p)
    }
  }

  /** Play a cue. It is logged, then played if the audio is running, not muted and the file is decoded. */
  play(id: SoundId, opts: PlayOptions = {}) {
    const now = this.env.now()
    const prev = this.last.get(id)
    if (prev !== undefined && now - prev < MIN_GAP_MS && !opts.delay) return
    this.last.set(id, now)
    this.fire(id, opts, false)
  }

  private fire(id: SoundId, opts: PlayOptions, late: boolean) {
    const def = SOUNDS[id]
    const gain = def.gain * (opts.gain ?? 1)
    const rate = ('rate' in def ? def.rate : 1) * (opts.rate ?? 1)
    const buf = this.buffers.get(def.file)
    const ac = this.ac
    const heard = !!ac && ac.state === 'running' && !this.muted && !!buf && !!this.sfxBus
    if (!late) this.log({ id, at: this.env.now(), gain, rate, heard })
    if (!ac || !buf || !this.sfxBus) {
      if (ac && !late && !this.muted) this.pending.push({ id, opts, at: this.env.now() })
      return
    }
    if (!heard) return
    const src = ac.createBufferSource(), g = ac.createGain()
    src.buffer = buf
    src.playbackRate.value = rate
    g.gain.value = gain
    src.connect(g).connect(this.sfxBus)
    src.start(ac.currentTime + (opts.delay ?? 0))
  }

  /**
   * A steady loop whose level the screen drives every frame (`set`), for the swim and the hum. The loop starts silent when the
   * file is decoded; a level of 0 is silence, 1 is the cue's full level. Stop it with `stop`.
   */
  ambient(id: AmbientId): { set(level: number): void; stop(): void } {
    let v = this.loops.get(id)
    if (!v) {
      v = new AmbientVoice(id, () => this.ac, () => this.buffers.get(AMBIENT[id].file) ?? null, () => this.sfxBus, (m) => this.note(m))
      this.loops.set(id, v)
      v.ready()
    }
    const voice = v
    return {
      set: (level) => voice.set(level),
      stop: () => {
        voice.stop()
        this.loops.delete(id)
      },
    }
  }

  /** a note in the log, for a check to read (not a sound) */
  note(msg: string) {
    this.log({ id: 'note', at: this.env.now(), gain: 0, rate: 0, heard: false, note: msg })
  }

  private log(c: Cue) {
    // repeats of the same note (a loop of something) are written once
    const key = c.id + (c.note ?? '')
    if (c.id === 'note' && key === this.lastLog) return
    this.lastLog = c.id === 'note' ? key : ''
    this.cues.push(c)
    if (this.cues.length > LOG_MAX) this.cues.splice(0, this.cues.length - LOG_MAX)
  }

  /** the cues played since the log was last cleared, by name (not the notes) */
  heard(): string[] {
    return this.cues.filter((c) => c.id !== 'note').map((c) => c.id)
  }

  clearLog() {
    this.cues.length = 0
    this.lastLog = ''
  }

  dispose() {
    this.music.dispose()
    this.loops.forEach((l) => l.stop())
    this.loops.clear()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility)
    void this.ac?.close().catch(() => undefined)
    this.ac = this.master = this.sfxBus = this.musicBus = null
    this.buffers.clear()
    this.decoding.clear()
  }
}

/** A looping sound made of overlapping copies of one buffer: each fades in over `AMBIENT_FADE` as the one before fades out. */
class AmbientVoice {
  private out: GainNode | null = null
  private level = 0
  private started = false
  private timer: ReturnType<typeof setInterval> | undefined
  private t0 = 0
  private next = 1
  private live: { src: AudioBufferSourceNode; g: GainNode }[] = []
  private audible = false

  constructor(
    private readonly id: AmbientId,
    private readonly ctx: () => AudioContext | null,
    private readonly buffer: () => AudioBuffer | null,
    private readonly bus: () => GainNode | null,
    private readonly note: (m: string) => void,
  ) {}

  set(level: number) {
    this.level = Math.min(1, Math.max(0, level))
    const audible = this.level > 0.03
    if (audible !== this.audible) {
      this.audible = audible
      this.note(`${this.id} ${audible ? 'on' : 'off'}`)
    }
    const ac = this.ctx()
    if (this.out && ac) this.out.gain.setTargetAtTime(this.level * AMBIENT[this.id].gain, ac.currentTime, 0.12)
  }

  /** start once the audio and the file are both there */
  ready() {
    if (this.started) return
    const ac = this.ctx(), buf = this.buffer(), bus = this.bus()
    if (!ac || !buf || !bus) return
    this.started = true
    this.out = ac.createGain()
    this.out.gain.value = this.level * AMBIENT[this.id].gain
    this.out.connect(bus)
    this.t0 = ac.currentTime + 0.05
    this.spawn(0, false)
    this.timer = setInterval(() => this.schedule(), 400)
  }

  private spawn(k: number, fadeIn: boolean) {
    const ac = this.ctx(), buf = this.buffer()
    if (!ac || !buf || !this.out) return
    const at = this.t0 + copyStart(k, buf.duration, AMBIENT_FADE)
    const src = ac.createBufferSource(), g = ac.createGain()
    src.buffer = buf
    src.connect(g).connect(this.out)
    if (fadeIn) g.gain.setValueCurveAtTime(fadeCurve(24, 'in'), at, AMBIENT_FADE)
    // this copy fades out over the seconds the next one fades in
    g.gain.setValueCurveAtTime(fadeCurve(24, 'out'), at + buf.duration - AMBIENT_FADE, AMBIENT_FADE)
    src.start(at)
    src.stop(at + buf.duration + 0.1)
    this.live.push({ src, g })
    if (this.live.length > 4) this.live.shift()
  }

  /** keep the next copy queued a little ahead of time */
  private schedule() {
    const ac = this.ctx(), buf = this.buffer()
    if (!ac || !buf) return
    while (this.t0 + copyStart(this.next, buf.duration, AMBIENT_FADE) < ac.currentTime + 2) this.spawn(this.next++, true)
  }

  stop() {
    clearInterval(this.timer)
    this.timer = undefined
    for (const l of this.live) {
      try {
        l.src.stop()
      } catch {
        // already ended
      }
    }
    this.live = []
    this.out?.disconnect()
    this.out = null
    this.started = false
  }
}
