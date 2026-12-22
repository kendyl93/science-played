/**
 * The sound kit's catalogue: every cue a screen can ask for, and the recorded file behind it. Nothing here is synthesised;
 * a cue is a recorded clip played at a level and a pitch (`rate`, the playback speed). Files are built by
 * `scripts/build-audio.py` into `public/audio/` and credited in CREDITS.md.
 */

/** the files under `public/audio/sfx/`, without `.m4a` */
export const FILES = [
  'chime', 'glock', 'bowl', 'harp', 'thud', 'boing', 'whoosh', 'whoosh-rev', 'button', 'select', 'settle', 'open', 'close',
  'up', 'down', 'tock', 'glass', 'glass2', 'ripple', 'pluck', 'confirm', 'drop', 'drop2', 'question', 'nope', 'cloth',
  'step1', 'step2', 'latch', 'hum', 'swim', 'bubbles', 'steam', 'wind', 'crackle', 'icecrack', 'zap',
] as const
export type FileId = (typeof FILES)[number]

export interface SoundDef {
  file: FileId
  /** level against the file's -3 dBFS peak, 0 to 1 */
  gain: number
  /** playback speed: 1 as recorded, 2 an octave up */
  rate?: number
}

/** a semitone step as a playback speed */
export const semi = (n: number) => Math.pow(2, n / 12)

/** Every cue, by name. Matter 1, Matter 2, the map and the planet view all play from this one table. */
export const SOUNDS = {
  // buttons and cards (every screen)
  button: { file: 'button', gain: 0.55 },
  select: { file: 'select', gain: 0.4 },
  cardOpen: { file: 'open', gain: 0.45 },
  cardClose: { file: 'close', gain: 0.35 },
  hint: { file: 'question', gain: 0.4 },
  goal: { file: 'pluck', gain: 0.3, rate: 1.2 },
  locked: { file: 'nope', gain: 0.4 },
  toast: { file: 'question', gain: 0.35, rate: 0.9 },
  // Matter 2: catching, releasing, the charge flip, the tun
  catchP: { file: 'glass', gain: 0.5, rate: 0.85 },
  catchN: { file: 'pluck', gain: 0.6, rate: 0.7 },
  catchE: { file: 'glass2', gain: 0.4, rate: 1.3 },
  catchA: { file: 'confirm', gain: 0.55, rate: 0.75 },
  release: { file: 'drop2', gain: 0.55, rate: 1.1 },
  flipPlus: { file: 'up', gain: 0.5 },
  flipMinus: { file: 'down', gain: 0.5 },
  flipOff: { file: 'tock', gain: 0.5 },
  tunCurl: { file: 'cloth', gain: 0.7, rate: 0.9 },
  tunUncurl: { file: 'cloth', gain: 0.6, rate: 1.25 },
  // Matter 2: the atom
  stick: { file: 'drop', gain: 0.6, rate: 0.8 },
  settle: { file: 'settle', gain: 0.5, rate: 0.85 },
  boing: { file: 'boing', gain: 0.5 },
  hit: { file: 'thud', gain: 0.8 },
  chime: { file: 'chime', gain: 0.55 },
  chimeSoft: { file: 'chime', gain: 0.3 },
  swell: { file: 'bowl', gain: 0.6, rate: 0.6 },
  neon: { file: 'bowl', gain: 0.8, rate: 0.5 },
  neonHarp: { file: 'harp', gain: 0.6, rate: 0.8 },
  exitOpen: { file: 'confirm', gain: 0.45, rate: 0.7 },
  // the dive
  whoosh: { file: 'whoosh', gain: 0.7, rate: 0.8 },
  burst: { file: 'whoosh', gain: 1, rate: 0.6 },
  burstThud: { file: 'thud', gain: 0.6, rate: 0.8 },
  ripple: { file: 'ripple', gain: 0.5, rate: 0.7 },
  introCard: { file: 'open', gain: 0.3, rate: 0.9 },
  // the win card and the stars
  win: { file: 'harp', gain: 0.7 },
  winChime: { file: 'chime', gain: 0.5, rate: 0.75 },
  star: { file: 'glock', gain: 0.6 },
  // the map and the planet view
  mapTap: { file: 'select', gain: 0.45 },
  mapDive: { file: 'whoosh', gain: 0.8, rate: 0.7 },
  mapBack: { file: 'whoosh-rev', gain: 0.7, rate: 0.8 },
  planetTap: { file: 'select', gain: 0.4, rate: 0.9 },
  step1: { file: 'step1', gain: 0.35, rate: 1.7 },
  step2: { file: 'step2', gain: 0.35, rate: 1.7 },
  play: { file: 'confirm', gain: 0.5, rate: 0.9 },
  unlock: { file: 'latch', gain: 0.6 },
  unlockHarp: { file: 'harp', gain: 0.5, rate: 0.9 },
  // Matter 1: Tardi, the levers, the argon and the plasma
  pitter1: { file: 'step1', gain: 0.26, rate: 2 },
  pitter2: { file: 'step2', gain: 0.26, rate: 1.9 },
  hop: { file: 'whoosh', gain: 0.2, rate: 1.8 },
  land: { file: 'thud', gain: 0.22, rate: 1.6 },
  leverHeat: { file: 'latch', gain: 0.55, rate: 0.9 },
  leverCool: { file: 'latch', gain: 0.55, rate: 1.25 },
  leverOff: { file: 'tock', gain: 0.5 },
  icecrack: { file: 'icecrack', gain: 0.5 },
  zap: { file: 'zap', gain: 0.35 },
  drip: { file: 'drop', gain: 0.3 },
  bubble: { file: 'drop2', gain: 0.35, rate: 1.5 },
  tinkle: { file: 'glass2', gain: 0.2 },
  through: { file: 'confirm', gain: 0.4, rate: 1.1 },
} as const satisfies Record<string, SoundDef>
export type SoundId = keyof typeof SOUNDS

/** the long loops: a file, and how loud it sits at full level */
export const AMBIENT = {
  swim: { file: 'swim', gain: 0.5 },
  hum: { file: 'hum', gain: 0.45 },
  // Matter 1: levelled by measured loudness so that each sits well under the effects at full
  bubbles: { file: 'bubbles', gain: 0.55 },
  steam: { file: 'steam', gain: 0.16 },
  wind: { file: 'wind', gain: 0.4 },
  crackle: { file: 'crackle', gain: 0.6 },
} as const satisfies Record<string, { file: FileId; gain: number }>
export type AmbientId = keyof typeof AMBIENT

/** the files only Matter 1 plays */
const MATTER1_ONLY: readonly FileId[] = ['bubbles', 'steam', 'wind', 'crackle', 'icecrack', 'zap']

/** the files each screen needs, fetched when it opens (small: a screen's group is a few hundred kilobytes, the whole folder under 0.9 MB) */
export const GROUPS = {
  ui: ['button', 'select', 'whoosh', 'whoosh-rev', 'question', 'step1', 'step2', 'confirm', 'glock', 'latch', 'harp'],
  matter2: FILES.filter((f) => !MATTER1_ONLY.includes(f) && f !== 'whoosh-rev' && f !== 'step1' && f !== 'step2' && f !== 'latch'),
  matter1: [
    'button', 'select', 'whoosh', 'whoosh-rev', 'question', 'step1', 'step2', 'confirm', 'glock', 'latch', 'harp', 'chime', 'glass', 'glass2',
    'drop', 'drop2', 'thud', 'cloth', 'tock', 'nope', 'open', 'close', 'swim', 'bubbles', 'steam', 'wind', 'crackle', 'icecrack', 'zap',
  ],
} as const satisfies Record<string, readonly FileId[]>
export type GroupId = keyof typeof GROUPS

/** the music: a file under `public/audio/music/` and how loud it sits (the effects bus is 1; music stays well under) */
export const MUSIC = {
  penumbra: { file: 'penumbra', level: 0.34, title: 'Penumbra' },
  unraveling: { file: 'unraveling', level: 0.34, title: 'Unraveling' },
  /** Matter 1's music: the seabed (never Penumbra, which is Matter 2's) */
  rest: { file: 'and-then-we-rest', level: 0.34, title: 'And Then We Rest' },
} as const
export type TrackId = keyof typeof MUSIC

/** seconds a track fades in at its start, and how long the loop crossfade (and the Penumbra to Unraveling one) lasts */
export const MUSIC_FADE_IN = 3
export const LOOP_FADE = 5
export const SWAP_FADE = 4.5
/** ambient loops overlap by this long at their seam */
export const AMBIENT_FADE = 0.9

export const sfxUrl = (file: FileId) => `${import.meta.env.BASE_URL}audio/sfx/${file}.m4a`
export const musicUrl = (t: TrackId) => `${import.meta.env.BASE_URL}audio/music/${MUSIC[t].file}.m4a`
