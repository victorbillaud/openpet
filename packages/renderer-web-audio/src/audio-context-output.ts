import type {
  AudioOutput,
  AudioOutputState,
  ScheduledSound,
} from "./renderer.ts"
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
  addEventListener(type: "statechange", listener: () => void): void
  removeEventListener(type: "statechange", listener: () => void): void
}

/** Provisional: by ear, starting point. */
const attackS = 0.01
/** Provisional: by ear, starting point. */
const releaseS = 0.03
/** The filter's resonance. Provisional: by ear, starting point. */
const filterQ = 5
/**
 * How far past `currentTime` a fade starts, a note counts as started, and a
 * note due earlier starts. Chrome 158 had rendered about
 * 6 ms past the `currentTime` a page read, so a ramp anchored at
 * `currentTime` began in the past and the gain jumped to where the ramp
 * already was. Provisional: about three times that.
 */
const fadeLeadS = 0.02
/**
 * How long `suspend`, or a stop of a started note, fades it. Provisional: by
 * ear, starting point.
 */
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

const silent: ScheduledSound = { stop() {}, fade() {} }

/**
 * @experimental An audio output on `context`, which it never creates. It plays
 * each note as a sawtooth through one resonant lowpass filter, a gain
 * envelope and a fader: a second gain, at 1 until a fade ramps it to 0. A
 * fade never cancels the envelope's automation, since the audio thread can
 * render a block between two calls, and the envelope would drop to 0 for
 * it. The audio thread may already have rendered past `currentTime`, so a
 * fade starts 20 ms past it, a note due earlier starts then, and a note
 * starting before then counts as started: a stop fades it over 15 ms rather
 * than cut it. A second fade or stop does nothing. `suspend` mutes: its
 * state reads suspended at once, so it plays no note scheduled from then. It
 * stops the notes not yet started, fades the started ones over 15 ms, or by their own
 * end when it comes first, and suspends the context once every note still
 * sounding has ended, so no frozen tail plays on `resume`. It stops waiting
 * once the context leaves running on its own, since a stopped clock ends
 * no note. A `resume` before it suspends the context cancels it.
 */
export function createAudioContextOutput(
  context: AudioContextLike
): AudioOutput & {
  suspend(): Promise<void>
  resume(): Promise<void>
} {
  /** Every note that hasn't ended, but those stopped before their start. */
  const sounds = new Set<Sound>()
  /** Counts `suspend` and `resume` calls, so a suspend knows if a later call overtook it. */
  let calls = 0
  /** From a `suspend` until the next `resume`. */
  let muted = false

  function stateOf(): AudioOutputState {
    if (context.state === "closed") return "closed"
    return muted || context.state !== "running" ? "suspended" : "running"
  }

  /** Whether the audio thread may already have rendered part of `sound`. */
  function started(sound: Sound) {
    return sound.note.startS < context.currentTime + fadeLeadS
  }

  function play(due: Note): Sound {
    const note = {
      ...due,
      startS: Math.max(due.startS, context.currentTime + fadeLeadS),
    }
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
    gain.value = 0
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
    const sound = { note, oscillator, fader: fader.gain, cut: false }
    oscillator.addEventListener("ended", () => sounds.delete(sound))
    sounds.add(sound)
    return sound
  }

  function stop(sound: Sound) {
    if (started(sound)) return fade(sound, muteFadeS)
    sound.cut = true
    sounds.delete(sound)
    sound.oscillator.stop(context.currentTime)
  }

  function fade(sound: Sound, seconds: number) {
    if (sound.cut) return
    sound.cut = true
    const { note } = sound
    const from = context.currentTime + fadeLeadS
    const end = Math.min(from + seconds, note.startS + note.lengthS)
    if (end <= from) return
    sound.fader.setValueAtTime(1, from)
    sound.fader.linearRampToValueAtTime(0, end)
    sound.oscillator.stop(end)
  }

  /** Settles once every sound in `sounding` has ended or the context isn't running. */
  function ended(sounding: readonly Sound[]) {
    return new Promise<void>((resolve) => {
      let left = sounding.length
      const settle = () => {
        if (left > 0 && context.state === "running") return
        context.removeEventListener("statechange", settle)
        resolve()
      }
      for (const { oscillator } of sounding) {
        oscillator.addEventListener("ended", () => {
          left--
          settle()
        })
      }
      context.addEventListener("statechange", settle)
      settle()
    })
  }

  return {
    get state() {
      return stateOf()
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
      if (stateOf() !== "running") return silent
      const sound = play(note)
      return {
        stop: () => stop(sound),
        fade: (seconds) => fade(sound, seconds),
      }
    },
    async suspend() {
      const call = ++calls
      muted = true
      const sounding: Sound[] = []
      for (const sound of sounds) {
        if (started(sound)) sounding.push(sound)
        stop(sound)
      }
      await ended(sounding)
      if (call !== calls) return
      await context.suspend()
    },
    resume() {
      calls++
      muted = false
      return context.resume()
    },
  }
}
