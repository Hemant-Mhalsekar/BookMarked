/**
 * Paper sounds made on the fly with the Web Audio API (no audio files): a page turning,
 * a corner being lifted, and the soft thud of a hard cover.
 */
class PageSounds {
  constructor() {
    this.ctx = null
    this.enabled = true
  }

  context() {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) return null
      this.ctx = new Ctx()
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
    return this.ctx
  }

  setEnabled(on) {
    this.enabled = Boolean(on)
  }

  noise(ctx, seconds, shape, level) {
    const size = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < size; i += 1) data[i] = (Math.random() * 2 - 1) * shape(i / size) * level
    const src = ctx.createBufferSource()
    src.buffer = buffer
    return src
  }

  pageTurn() {
    if (!this.enabled) return
    const ctx = this.context()
    if (!ctx) return
    const duration = 0.22
    const src = this.noise(ctx, duration, (t) => Math.sin(t * Math.PI), 0.35)
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1400, ctx.currentTime)
    filter.frequency.exponentialRampToValueAtTime(2800, ctx.currentTime + duration)
    filter.Q.value = 1.4
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
    src.connect(filter).connect(gain).connect(ctx.destination)
    src.start()
    src.stop(ctx.currentTime + duration)
  }

  rustle() {
    if (!this.enabled) return
    const ctx = this.context()
    if (!ctx) return
    const duration = 0.11
    const src = this.noise(ctx, duration, () => 1, 0.22)
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 2100
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.05, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
    src.connect(filter).connect(gain).connect(ctx.destination)
    src.start()
    src.stop(ctx.currentTime + duration)
  }

  coverThud() {
    if (!this.enabled) return
    const ctx = this.context()
    if (!ctx) return
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(115, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.16)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 260
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.22, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
    osc.connect(filter).connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.19)
  }
}

export const pageSounds = new PageSounds()
