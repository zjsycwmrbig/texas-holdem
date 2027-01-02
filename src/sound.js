// Zero-dependency Web Audio synthesizer for crisp, reliable poker sound effects.
// Unlocks cleanly on first user gesture (Chrome / Safari / iOS) and safely no-ops in Node tests.

class SoundEngine {
  constructor() {
    this.enabled = true
    this.ctx = null
    this.master = null
    this.unlocked = false
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag)
    if (this.enabled) this.unlock()
  }

  _ensureContext() {
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Ctor) return null
    try {
      if (!this.ctx) {
        this.ctx = new Ctor()
        const gain = this.ctx.createGain()
        gain.gain.value = 0.85
        gain.connect(this.ctx.destination)
        this.master = gain
      }
      return this.ctx
    } catch {
      return null
    }
  }

  // Must be called synchronously inside a pointerdown / touchstart / click / keydown gesture.
  unlock() {
    const ctx = this._ensureContext()
    if (!ctx) return
    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {})
      }
      if (!this.unlocked) {
        // Silent 1-sample buffer trick required by iOS Safari / WebKit to fully unlock audio output.
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050)
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.connect(this.master || ctx.destination)
        src.start(0)
        this.unlocked = true
      }
    } catch {
      /* ignore */
    }
  }

  _run(fn) {
    if (!this.enabled) return
    const ctx = this._ensureContext()
    if (!ctx) return
    if (ctx.state === 'running') {
      try {
        fn(ctx, this.master || ctx.destination)
      } catch {
        /* ignore */
      }
      return
    }
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (this.enabled && ctx.state === 'running') fn(ctx, this.master || ctx.destination)
        })
        .catch(() => {})
    }
  }

  _tone(ctx, dest, freq, startOffset, duration, { type = 'sine', gain = 0.22, endFreq = null } = {}) {
    const now = ctx.currentTime + startOffset
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(gain, now + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g)
    g.connect(dest)
    osc.start(now)
    osc.stop(now + duration + 0.03)
  }

  _noise(ctx, dest, startOffset, duration, { freq = 2000, gain = 0.22, q = 1.4 } = {}) {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration))
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 1.4)
      data[i] = (Math.random() * 2 - 1) * env
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = q
    const g = ctx.createGain()
    const now = ctx.currentTime + startOffset
    g.gain.setValueAtTime(gain, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    src.connect(filter)
    filter.connect(g)
    g.connect(dest)
    src.start(now)
  }

  play(kind) {
    if (!this.enabled) return
    this._run((ctx, dest) => {
      switch (kind) {
        case 'deal':
          // Crisp two-card flick sound
          this._noise(ctx, dest, 0, 0.075, { freq: 2400, gain: 0.26 })
          this._tone(ctx, dest, 540, 0, 0.05, { type: 'triangle', gain: 0.14, endFreq: 860 })
          this._noise(ctx, dest, 0.09, 0.075, { freq: 2700, gain: 0.24 })
          this._tone(ctx, dest, 620, 0.09, 0.055, { type: 'triangle', gain: 0.14, endFreq: 960 })
          break
        case 'flip':
          this._noise(ctx, dest, 0, 0.085, { freq: 3000, gain: 0.28 })
          this._tone(ctx, dest, 700, 0.01, 0.065, { type: 'triangle', gain: 0.16, endFreq: 1120 })
          break
        case 'chip':
          // Ceramic poker chip clink
          this._tone(ctx, dest, 1850, 0, 0.055, { type: 'triangle', gain: 0.2, endFreq: 1400 })
          this._tone(ctx, dest, 2650, 0.035, 0.06, { type: 'sine', gain: 0.18, endFreq: 2100 })
          break
        case 'raise':
          // Stacked chips push-in
          this._tone(ctx, dest, 1520, 0, 0.055, { type: 'triangle', gain: 0.2, endFreq: 1960 })
          this._tone(ctx, dest, 2180, 0.04, 0.06, { type: 'triangle', gain: 0.2, endFreq: 2680 })
          this._tone(ctx, dest, 2880, 0.085, 0.07, { type: 'sine', gain: 0.18, endFreq: 3200 })
          break
        case 'check':
          // Double knuckle tap on felt table
          this._tone(ctx, dest, 220, 0, 0.055, { type: 'triangle', gain: 0.26, endFreq: 110 })
          this._tone(ctx, dest, 250, 0.085, 0.055, { type: 'triangle', gain: 0.24, endFreq: 120 })
          break
        case 'fold':
          // Card slide away
          this._noise(ctx, dest, 0, 0.11, { freq: 950, gain: 0.24, q: 1.1 })
          this._tone(ctx, dest, 340, 0, 0.11, { type: 'sine', gain: 0.15, endFreq: 160 })
          break
        case 'turn':
          // Gentle two-note chime reminding it's your turn
          this._tone(ctx, dest, 659.25, 0, 0.11, { type: 'sine', gain: 0.18 })
          this._tone(ctx, dest, 880, 0.08, 0.15, { type: 'sine', gain: 0.18 })
          break
        case 'win':
          this._tone(ctx, dest, 523.25, 0, 0.14, { type: 'triangle', gain: 0.22 })
          this._tone(ctx, dest, 659.25, 0.08, 0.15, { type: 'triangle', gain: 0.22 })
          this._tone(ctx, dest, 783.99, 0.16, 0.24, { type: 'triangle', gain: 0.24 })
          break
        case 'lose':
          this._tone(ctx, dest, 392, 0, 0.16, { type: 'sine', gain: 0.18 })
          this._tone(ctx, dest, 311.13, 0.13, 0.25, { type: 'sine', gain: 0.18 })
          break
        case 'fanfare_legend':
          // Heroic major-9th arpeggio for 赌神 / 赌怪 / 天选之子
          this._tone(ctx, dest, 523.25, 0, 0.14, { type: 'triangle', gain: 0.22 })
          this._tone(ctx, dest, 659.25, 0.07, 0.15, { type: 'triangle', gain: 0.22 })
          this._tone(ctx, dest, 783.99, 0.14, 0.18, { type: 'triangle', gain: 0.24 })
          this._tone(ctx, dest, 1046.5, 0.22, 0.34, { type: 'triangle', gain: 0.26 })
          this._tone(ctx, dest, 1174.66, 0.29, 0.3, { type: 'sine', gain: 0.16 })
          break
        case 'fanfare_funny':
          // Playful upbeat bounce for 偷鸡王 / 精准止损 / 以弱胜强
          this._tone(ctx, dest, 587.33, 0, 0.09, { type: 'triangle', gain: 0.2 })
          this._tone(ctx, dest, 739.99, 0.075, 0.09, { type: 'triangle', gain: 0.2 })
          this._tone(ctx, dest, 987.77, 0.15, 0.2, { type: 'triangle', gain: 0.22 })
          break
        case 'fanfare_tragic':
          // Dramatic descending "wah-wah" for 痛失好局 / 慈善赌王 / 冤种爆冷
          this._tone(ctx, dest, 440, 0, 0.16, { type: 'sawtooth', gain: 0.13, endFreq: 415 })
          this._tone(ctx, dest, 392, 0.15, 0.17, { type: 'sawtooth', gain: 0.13, endFreq: 370 })
          this._tone(ctx, dest, 349.23, 0.3, 0.32, { type: 'triangle', gain: 0.18, endFreq: 293 })
          break
        case 'click':
          this._tone(ctx, dest, 960, 0, 0.04, { type: 'sine', gain: 0.14, endFreq: 720 })
          break
      }
    })
  }
}

export const sound = new SoundEngine()
