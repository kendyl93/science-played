/** Sound effects the sim can ask for. */
export interface Sfx {
  hit(): void
  click(): void
  autoOff(delay: number): void
  moment(): void
  chip(): void
  jump(): void
  win(): void
  door(): void
}

export interface WinResult {
  hits: number
  stars: number
  /** seconds from the start of the run */
  secs: number
}

/** What the sim needs from the world around it. The game wires these to sound, toasts and the win card. */
export interface Host {
  sfx: Sfx
  toast(msg: string, ms?: number): void
  holdToast(on: boolean): void
  win(r: WinResult): void
}
