import { createStore, type Store } from '../../lib/store'

export interface ToastView {
  text: string
  on: boolean
}

/**
 * The line of text above the controls. A message stays for `ms`. While the state-change card sits low
 * on screen it holds toasts back, and the one that was waiting shows when the card closes (if it is
 * still fresh: under 8 s old).
 */
export class Toasts {
  readonly view: Store<ToastView> = createStore<ToastView>({ text: '', on: false })
  private timer: ReturnType<typeof setTimeout> | undefined
  private held = false
  private pend: [string, number, number] | null = null

  constructor(private readonly now: () => number) {}

  show(msg: string, ms = 6000) {
    if (!msg) return
    if (this.held) {
      this.pend = [msg, ms, this.now()]
      return
    }
    this.view.set({ text: msg, on: true })
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.view.set({ ...this.view.get(), on: false }), ms)
  }

  hold(on: boolean) {
    const v = this.view.get()
    if (on && !this.held) {
      this.held = true
      if (v.on) {
        this.pend = [v.text, 4000, this.now()]
        this.view.set({ ...v, on: false })
        clearTimeout(this.timer)
      }
    } else if (!on && this.held) {
      this.held = false
      if (this.pend && this.now() - this.pend[2] < 8) this.show(this.pend[0], this.pend[1])
      this.pend = null
    }
  }

  dispose() {
    clearTimeout(this.timer)
  }
}
