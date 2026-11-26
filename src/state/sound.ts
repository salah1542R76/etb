import { useComfort } from './comfort'

interface Tone {
  /** Fréquence de départ et d'arrivée, en hertz. */
  from: number
  to?: number
  /** Début et durée, en secondes. */
  at: number
  length: number
  gain: number
  wave?: OscillatorType
}

/** Petits sons dessinés en code : rien à télécharger. */
export const SOUNDS = {
  tap: [
    { from: 1250, to: 860, at: 0, length: 0.05, gain: 0.07 },
    { from: 2500, to: 1700, at: 0, length: 0.025, gain: 0.025 },
  ],
  select: [
    { from: 660, at: 0, length: 0.09, gain: 0.07 },
    { from: 990, at: 0.055, length: 0.13, gain: 0.065 },
  ],
  on: [
    { from: 520, to: 780, at: 0, length: 0.1, gain: 0.08 },
    { from: 1040, at: 0.07, length: 0.1, gain: 0.045 },
  ],
  off: [{ from: 700, to: 430, at: 0, length: 0.11, gain: 0.07 }],
  tick: [{ from: 1900, to: 1500, at: 0, length: 0.018, gain: 0.03, wave: 'triangle' }],
  open: [
    { from: 240, to: 620, at: 0, length: 0.24, gain: 0.05 },
    { from: 480, to: 1240, at: 0.03, length: 0.22, gain: 0.025 },
  ],
  close: [{ from: 620, to: 250, at: 0, length: 0.2, gain: 0.05 }],
  burst: [
    { from: 180, to: 720, at: 0, length: 0.32, gain: 0.06, wave: 'triangle' },
    { from: 784, at: 0.12, length: 0.2, gain: 0.045 },
    { from: 1175, at: 0.2, length: 0.26, gain: 0.04 },
  ],
  win: [
    { from: 659, at: 0, length: 0.16, gain: 0.07 },
    { from: 784, at: 0.08, length: 0.16, gain: 0.07 },
    { from: 1047, at: 0.16, length: 0.18, gain: 0.075 },
    { from: 1319, at: 0.25, length: 0.4, gain: 0.06 },
  ],
  shutter: [
    { from: 2600, to: 900, at: 0, length: 0.04, gain: 0.05, wave: 'square' },
    { from: 1500, to: 600, at: 0.08, length: 0.06, gain: 0.04, wave: 'square' },
  ],
  purr: [
    { from: 640, to: 900, at: 0, length: 0.11, gain: 0.03 },
    { from: 900, to: 600, at: 0.1, length: 0.14, gain: 0.026 },
    ...[0, 1, 2, 3, 4].map((i): Tone => ({ from: 92, to: 74, at: 0.26 + i * 0.085, length: 0.07, gain: 0.09, wave: 'triangle' })),
  ],
} satisfies Record<string, Tone[]>

export type SoundName = keyof typeof SOUNDS

let context: AudioContext | undefined
let last = 0

/** Joue un son si la personne les garde. Jamais bloquant, jamais deux fois dans le même instant. */
export function play(name: SoundName) {
  if (!useComfort.getState().sound || typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
    const now = context.currentTime
    if (now - last < 0.024) return
    last = now
    for (const tone of SOUNDS[name] as Tone[]) {
      const start = now + tone.at + 0.004
      const osc = context.createOscillator()
      const amp = context.createGain()
      osc.type = tone.wave ?? 'sine'
      osc.frequency.setValueAtTime(tone.from, start)
      if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, start + tone.length)
      amp.gain.setValueAtTime(0.0001, start)
      amp.gain.exponentialRampToValueAtTime(tone.gain, start + Math.min(0.012, tone.length / 3))
      amp.gain.exponentialRampToValueAtTime(0.0001, start + tone.length)
      osc.connect(amp).connect(context.destination)
      osc.start(start)
      osc.stop(start + tone.length + 0.02)
    }
    if (name === 'on' || name === 'select' || name === 'win') navigator.vibrate?.(name === 'win' ? [8, 40, 12] : 6)
  } catch {
    // Pas d'audio ici : l'app continue en silence.
  }
}
