import {
  presentationDelayMs,
  type Frame,
  type Renderer,
  type SyllableEvent,
} from "@openpet/contract"
import { noteOf, voiceDefaults, type Note, type Voice } from "./voice.ts"

/**
 * Provisional: ITU-R BT.1359 puts the detectability threshold for sound
 * lagging the image at about 125 ms.
 */
const lateDropMs = 125

/** Provisional, no source. */
const fadeSeconds = 0.015

/** @experimental An AudioContext's state, with Safari's `"interrupted"` read as `"suspended"`. */
export type AudioOutputState = "suspended" | "running" | "closed"

/**
 * @experimental What the renderer needs from an audio output. Its members keep
 * the names and units of AudioContext, so an AudioContext can be wrapped
 * without translation.
 */
export interface AudioOutput {
  /** Only a running output plays. */
  readonly state: AudioOutputState
  /** The audio clock, in seconds. */
  readonly currentTime: number
  /** The reported processing latency, in seconds, when the browser gives one. */
  readonly baseLatency?: number
  /** The reported output latency, in seconds, when the browser gives one. */
  readonly outputLatency?: number
  /**
   * A sample's time on the audio clock and the host time it reaches the
   * output. Missing, or with a `performanceTime` of 0, when the browser gives
   * none yet.
   */
  getOutputTimestamp?(): {
    readonly contextTime?: number
    readonly performanceTime?: number
  }
  schedule(note: Note): ScheduledSound
}

/** @experimental */
export interface ScheduledSound {
  /** Before its start: it never sounds. */
  stop(): void
  /** After its start: it fades to silence over `seconds`. */
  fade(seconds: number): void
}

/**
 * @experimental Schedules each syllable as one note on the output's audio
 * clock so it is heard at its time plus the clock offset plus
 * `presentationDelayMs` on the host clock, the moment the canvas playhead
 * presents that time, and never earlier. The note is fixed then, from
 * `voice` over `voiceDefaults` and the affect of the frame the syllable
 * arrived with. The offset is learned as the canvas learns it. It takes the
 * output latency from a fresh timestamp pair per syllable, else from
 * `baseLatency` plus `outputLatency`, never from both. A pair from before it
 * last saw the output start running is stale: Safari 27 returns the pair from
 * before a suspend for its first reads after the resume. A syllable more
 * than 125 ms past its time on the host clock is dropped, and so is one that
 * arrives while the output isn't running. When it sees the output not
 * running, it stops every sound not yet started and forgets them all. A
 * cancel stops a sound before its start and fades it after, and an id it
 * doesn't know is ignored. An output that throws throws from `render`, so the
 * runtime detaches the renderer.
 */
export function createWebAudioRenderer(options: {
  readonly output: AudioOutput
  readonly voice?: Partial<Voice>
  readonly now?: () => number
}): Renderer {
  const { output, now = () => performance.now() } = options
  const voice = { ...voiceDefaults, ...options.voice }
  let offset = Infinity
  let runningSince = Infinity
  const sounds = new Map<
    string,
    {
      readonly sound: ScheduledSound
      readonly start: number
      readonly end: number
    }
  >()

  function toAudioClock(due: number, at: number) {
    const { contextTime, performanceTime = 0 } =
      output.getOutputTimestamp?.() ?? {}
    const fresh = performanceTime > 0 && performanceTime >= runningSince
    if (fresh && contextTime !== undefined) {
      return contextTime + (due - performanceTime) / 1000
    }
    const latency = (output.baseLatency ?? 0) + (output.outputLatency ?? 0)
    return output.currentTime + (due - at) / 1000 - latency
  }

  function play({ id, timeMs, payload }: SyllableEvent, { channels }: Frame) {
    const due = timeMs + offset + presentationDelayMs
    const at = now()
    if (at - due > lateDropMs) return
    const start = Math.max(toAudioClock(due, at), output.currentTime)
    const affect = {
      pleasantness: channels["affect.pleasantness"] ?? 0,
      energy: channels["affect.energy"] ?? 0,
    }
    const sound = output.schedule({
      startS: start,
      ...noteOf(payload, affect, voice),
    })
    sounds.set(id, { sound, start, end: start + payload.lengthMs / 1000 })
  }

  function cancel(target: string) {
    const scheduled = sounds.get(target)
    if (!scheduled) return
    sounds.delete(target)
    if (output.currentTime < scheduled.start) scheduled.sound.stop()
    else scheduled.sound.fade(fadeSeconds)
  }

  return {
    capabilities: { channels: ["affect.pleasantness", "affect.energy"] },
    render(frame, events) {
      offset = Math.min(offset, now() - frame.timeMs)
      const running = output.state === "running"
      if (!running) runningSince = Infinity
      else if (runningSince === Infinity) runningSince = now()
      for (const [id, { sound, start, end }] of sounds) {
        if (!running && output.currentTime < start) sound.stop()
        if (!running || end <= output.currentTime) sounds.delete(id)
      }
      for (const event of events) {
        if (event.kind === "syllable" && running) play(event, frame)
        else if (event.kind === "cancel") cancel(event.payload.target)
      }
    },
  }
}
