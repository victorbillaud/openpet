import type { AudioOutput, AudioOutputState } from "./renderer.ts"
import type { Note } from "./voice.ts"

interface AudioParamLike {
  value: number
  setValueAtTime(value: number, time: number): unknown
  linearRampToValueAtTime(value: number, time: number): unknown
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

interface Sound {
  readonly note: Note
  readonly oscillator: OscillatorLike
  readonly fader: AudioParamLike
  /** Stopped or faded, so it takes no other stop or fade. */
  cut: boolean
}

/**
 * @experimental An audio output on `context`, which it never creates. It plays
 * each note as a sawtooth through one resonant lowpass filter, a gain
 * envelope and a fader: a second gain, at 1 until a fade ramps it to 0. A
 * fade never cancels the envelope's automation, since the audio thread can
 * render a block between two calls, and the envelope would drop to 0 for
 * it. A second fade or stop does nothing. `suspend` mutes: it stops the
 * notes not yet started, fades the sounding ones over 15 ms, or by their own
 * end when it comes first, and suspends the context once they have faded,
 * so no frozen tail plays on `resume`.
 */
export function createAudioContextOutput(
  context: AudioContextLike
): AudioOutput & {
  suspend(): Promise<void>
  resume(): Promise<void>
} {
  const playing = new Set<Sound>()

  function play(note: Note): Sound {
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
    const envelope = context.createGain()
    const { gain } = envelope
    gain.setValueAtTime(0, note.startS)
    gain.linearRampToValueAtTime(note.peak, note.startS + attack)
    gain.linearRampToValueAtTime(note.peak, endS - release)
    gain.linearRampToValueAtTime(0, endS)
    const fader = context.createGain()
    oscillator.connect(filter)
    filter.connect(envelope)
    envelope.connect(fader)
    fader.connect(context.destination)
    oscillator.start(note.startS)
    oscillator.stop(endS)
    return { note, oscillator, fader: fader.gain, cut: false }
  }

  function stop(sound: Sound) {
    playing.delete(sound)
    if (sound.cut) return
    sound.cut = true
    sound.oscillator.stop(context.currentTime)
  }

  function fade(sound: Sound, seconds: number) {
    playing.delete(sound)
    if (sound.cut) return Promise.resolve()
    sound.cut = true
    const { note } = sound
    const time = context.currentTime
    const end = Math.min(time + seconds, note.startS + note.lengthS)
    sound.fader.setValueAtTime(1, time)
    sound.fader.linearRampToValueAtTime(0, end)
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
