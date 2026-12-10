import type { AudioOutput, AudioOutputState } from "./renderer.ts"
import type { Note } from "./voice.ts"

interface AudioParamLike {
  value: number
  setValueAtTime(value: number, time: number): unknown
  linearRampToValueAtTime(value: number, time: number): unknown
  cancelScheduledValues(time: number): unknown
}

interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown
}

interface OscillatorLike extends AudioNodeLike {
  type: string
  readonly frequency: AudioParamLike
  start(when: number): void
  stop(when: number): void
  addEventListener(type: "ended", listener: () => void): void
}

/** @experimental The part of an AudioContext that `createAudioContextOutput` uses. */
export interface AudioContextLike {
  readonly state: AudioOutputState | "interrupted"
  readonly currentTime: number
  readonly baseLatency?: number
  readonly outputLatency?: number
  getOutputTimestamp?(): {
    readonly contextTime?: number
    readonly performanceTime?: number
  }
  readonly destination: AudioNodeLike
  createOscillator(): OscillatorLike
  createBiquadFilter(): AudioNodeLike & {
    type: string
    readonly frequency: AudioParamLike
    readonly Q: AudioParamLike
  }
  createGain(): AudioNodeLike & { readonly gain: AudioParamLike }
  suspend(): Promise<void>
  resume(): Promise<void>
}

/** Provisional: by ear, starting point. */
const attackS = 0.01
/** Provisional: by ear, starting point. */
const releaseS = 0.03
/** The filter's resonance. Provisional: by ear, starting point. */
const filterQ = 5
/** How long `suspend` fades a sounding note. Provisional: by ear, starting point. */
const muteFadeS = 0.015

/** A note shorter than the attack plus the release shrinks both alike. */
function rampsOf(lengthS: number) {
  const scale = Math.min(1, lengthS / (attackS + releaseS))
  return { attack: attackS * scale, release: releaseS * scale }
}

function envelopeAt({ startS, lengthS, peak }: Note, time: number) {
  const { attack, release } = rampsOf(lengthS)
  const endS = startS + lengthS
  if (time <= startS || time >= endS) return 0
  if (time < startS + attack) return (peak * (time - startS)) / attack
  if (time > endS - release) return (peak * (endS - time)) / release
  return peak
}

interface Playing {
  readonly note: Note
  readonly oscillator: OscillatorLike
  readonly gain: AudioParamLike
}

/**
 * @experimental An audio output on `context`, which it never creates. It plays
 * each note as a sawtooth through one resonant lowpass filter and a gain
 * envelope, and fades without cancelAndHoldAtTime, which Firefox lacks.
 * `suspend` mutes: it stops the notes not yet started, fades the sounding
 * ones over 15 ms, or by their own end when it comes first, and suspends the context once they have faded, so no
 * frozen tail plays on `resume`.
 */
export function createAudioContextOutput(
  context: AudioContextLike
): AudioOutput & {
  suspend(): Promise<void>
  resume(): Promise<void>
} {
  const playing = new Set<Playing>()

  function play(note: Note): Playing {
    const endS = note.startS + note.lengthS
    const { attack, release } = rampsOf(note.lengthS)
    const oscillator = context.createOscillator()
    oscillator.type = "sawtooth"
    oscillator.frequency.setValueAtTime(note.pitchHz, note.startS)
    oscillator.frequency.linearRampToValueAtTime(note.endPitchHz, endS)
    const filter = context.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = note.filterHz
    filter.Q.value = filterQ
    const amplifier = context.createGain()
    const { gain } = amplifier
    gain.setValueAtTime(0, note.startS)
    gain.linearRampToValueAtTime(note.peak, note.startS + attack)
    gain.linearRampToValueAtTime(note.peak, endS - release)
    gain.linearRampToValueAtTime(0, endS)
    oscillator.connect(filter)
    filter.connect(amplifier)
    amplifier.connect(context.destination)
    oscillator.start(note.startS)
    oscillator.stop(endS)
    return { note, oscillator, gain }
  }

  function stop(sound: Playing) {
    playing.delete(sound)
    sound.oscillator.stop(context.currentTime)
  }

  function fade(sound: Playing, seconds: number) {
    playing.delete(sound)
    const { note } = sound
    const time = context.currentTime
    const end = Math.min(time + seconds, note.startS + note.lengthS)
    sound.gain.cancelScheduledValues(time)
    sound.gain.setValueAtTime(envelopeAt(note, time), time)
    sound.gain.linearRampToValueAtTime(0, end)
    sound.oscillator.stop(end)
    return new Promise<void>((resolve) => {
      sound.oscillator.addEventListener("ended", () => resolve())
    })
  }

  return {
    get state() {
      return context.state === "interrupted" ? "suspended" : context.state
    },
    get currentTime() {
      return context.currentTime
    },
    get baseLatency() {
      return context.baseLatency
    },
    get outputLatency() {
      return context.outputLatency
    },
    getOutputTimestamp: () => context.getOutputTimestamp?.() ?? {},
    schedule(note) {
      for (const sound of playing) {
        if (sound.note.startS + sound.note.lengthS <= context.currentTime) {
          playing.delete(sound)
        }
      }
      const sound = play(note)
      playing.add(sound)
      return {
        stop: () => stop(sound),
        fade: (seconds) => void fade(sound, seconds),
      }
    },
    async suspend() {
      const fading: Promise<void>[] = []
      for (const sound of playing) {
        const { startS, lengthS } = sound.note
        if (context.currentTime < startS) stop(sound)
        else if (context.currentTime < startS + lengthS) {
          fading.push(fade(sound, muteFadeS))
        }
      }
      playing.clear()
      if (context.state === "running") await Promise.all(fading)
      await context.suspend()
    },
    resume: () => context.resume(),
  }
}
