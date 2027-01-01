export type MascotEvent =
  | 'input'
  | 'encrypt'
  | 'encrypted'
  | 'decrypting'
  | 'decrypted'
  | 'error'
  | 'copy'
  | 'reset'
export type MascotAction = Exclude<MascotEvent, 'encrypted' | 'reset'> | 'idle' | 'blink'
export type Frame = { action: MascotAction; finish: boolean; revision: number; reduced: boolean }

const duration = { blink: 160, input: 360, decrypted: 550, copy: 750, error: 1100 }

// A single live alarm. Encryption pauses at the open slot until both the
// insertion and the real operation have completed. No message data enters here.
export class Mailbox {
  private frame: Frame
  private timer?: ReturnType<typeof setTimeout>
  private active = false
  private inputAt = -Infinity
  private started = 0
  private generation = 0
  constructor(
    private readonly display: (frame: Frame) => void,
    reduced = false,
  ) {
    this.frame = { action: 'idle', finish: false, revision: 0, reduced }
  }

  private cancel() {
    this.generation++
    clearTimeout(this.timer)
  }

  private after(delay: number, run: () => void) {
    this.cancel()
    const generation = this.generation
    this.timer = setTimeout(() => {
      if (generation === this.generation && this.active) run()
    }, delay)
  }

  private show(action: MascotAction) {
    this.cancel()
    this.frame = { ...this.frame, action, finish: false, revision: this.frame.revision + 1 }
    this.display(this.frame)
    if (action === 'idle') {
      if (this.active && !this.frame.reduced)
        this.after(4000 + Math.random() * 4000, () => this.show('blink'))
    } else if (action !== 'encrypt' && action !== 'decrypting') {
      this.after(this.frame.reduced ? 1100 : duration[action], () => this.show('idle'))
    }
  }

  setVisible(visible: boolean) {
    if (this.active === visible) return
    this.active = visible
    this.inputAt = -Infinity
    this.show('idle')
  }

  dispose() {
    this.active = false
    this.cancel()
  }

  setReduced(reduced: boolean) {
    if (this.frame.reduced === reduced) return
    this.frame = { ...this.frame, reduced }
    if (this.frame.action === 'idle' || this.frame.action === 'blink') this.show('idle')
    else this.display(this.frame)
  }

  fire = (event: MascotEvent) => {
    if (!this.active) return
    const now = performance.now()
    if (event === 'reset') {
      this.inputAt = -Infinity
      this.show('idle')
    } else if (event === 'input') {
      if (now - this.inputAt < 700) return
      this.inputAt = now
      this.show('input')
    } else if (event === 'encrypt') {
      this.started = now
      this.show(event)
    } else if (event === 'encrypted') {
      if (this.frame.action !== 'encrypt' || this.frame.finish) return
      this.after(Math.max(0, 300 - (now - this.started)), () => {
        this.frame = { ...this.frame, finish: true }
        this.display(this.frame)
        this.after(this.frame.reduced ? 1100 : 265, () => this.show('idle'))
      })
    } else if (event !== 'decrypted' || this.frame.action === 'decrypting') {
      this.show(event)
    }
  }
}
