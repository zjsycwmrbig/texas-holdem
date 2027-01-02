// Zero-dependency Web Audio synthesizer for crisp poker sound effects.
// Safe in headless/Node test environments (no-op when AudioContext is unavailable).

class SoundEngine {
  constructor() {
    this.enabled = true
    this.ctx = null
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag)
  }

  _context() {
    if (!this.enabled) return null
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Ctor) return null
    try {
      if (!this.ctx) this.ctx = new Ctor()
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
      return this.ctx
    } catch {
      return null
    }
  }

  _tone(freq, startOffset, duration, { type = 'sine', gain = 0.08, endFreq = null } = {}) {
    const ctx = this._context()
    if (!ctx) return
    const now = ctx.currentTime + startOffset
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  _noise(startOffset, duration, { freq = 1800, gain = 0.06 } = {}) {
    const ctx = this._context()
    if (!ctx) return
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration))
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < sampleCount; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = 1.6
    const g = ctx.createGain()
    const now = ctx.currentTime + startOffset
    g.gain.setValueAtTime(gain, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    src.connect(filter)
    filter.connect(g)
    g.connect(ctx.destination)
    src.start(now)
  }

  play(kind) {
    if (!this.enabled) return
    switch (kind) {
      case 'deal':
        this._noise(0, 0.065, { freq: 2400, gain: 0.07 })
        this._tone(520, 0, 0.045, { type: 'triangle', gain: 0.03, endFreq: 840 })
        break
      case 'flip':
        this._noise(0, 0.075, { freq: 2900, gain: 0.08 })
        this._tone(660, 0.01, 0.055, { type: 'triangle', gain: 0.035, endFreq: 980 })
        break
      case 'chip':
        this._tone(1680, 0, 0.05, { type: 'triangle', gain: 0.06, endFreq: 1320 })
        this._tone(2420, 0.032, 0.055, { type: 'sine', gain: 0.05, endFreq: 1900 })
        break
      case 'raise':
        this._tone(1420, 0, 0.05, { type: 'triangle', gain: 0.065, endFreq: 1850 })
        this._tone(2100, 0.04, 0.065, { type: 'triangle', gain: 0.06, endFreq: 2560 })
        break
      case 'check':
        this._tone(210, 0, 0.045, { type: 'triangle', gain: 0.07, endFreq: 120 })
        this._tone(240, 0.075, 0.045, { type: 'triangle', gain: 0.06, endFreq: 135 })
        break
      case 'fold':
        this._noise(0, 0.08, { freq: 900, gain: 0.055 })
        this._tone(300, 0, 0.09, { type: 'sine', gain: 0.04, endFreq: 170 })
        break
      case 'turn':
        this._tone(660, 0, 0.09, { type: 'sine', gain: 0.055 })
        this._tone(880, 0.07, 0.12, { type: 'sine', gain: 0.05 })
        break
      case 'win':
        this._tone(523.25, 0, 0.13, { type: 'triangle', gain: 0.075 })
        this._tone(659.25, 0.08, 0.14, { type: 'triangle', gain: 0.075 })
        this._tone(783.99, 0.16, 0.22, { type: 'triangle', gain: 0.08 })
        break
      case 'lose':
        this._tone(392, 0, 0.15, { type: 'sine', gain: 0.055 })
        this._tone(311.13, 0.12, 0.22, { type: 'sine', gain: 0.055 })
        break
      case 'click':
        this._tone(920, 0, 0.03, { type: 'sine', gain: 0.03, endFreq: 680 })
        break
    }
  }
}

export const sound = new SoundEngine()
