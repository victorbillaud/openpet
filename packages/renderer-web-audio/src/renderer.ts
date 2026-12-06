import {
  presentationDelayMs,
  type Renderer,
  type Syllable,
  type SyllableEvent,
} from "@openpet/contract"

/**
 * Provisional: ITU-R BT.1359 puts the detectability threshold for sound
 * lagging the image at about 125 ms.
 */
const lateDropMs = 125

/** Provisional, no source. */
const fadeSeconds = 0.015

/**
 * @experimental What the renderer needs from an audio output. `currentTime`,
 * `outputLatency` and `getOutputTimestamp` keep the names and units of
 * AudioContext, so an AudioContext can be wrapped without translation.
 */
export interface AudioOutput {
  /** The audio clock, in seconds. */
  readonly currentTime: number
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
  /** Schedules a syllable to start at `when`, in seconds on the audio clock. */
  schedule(syllable: Syllable, when: number): ScheduledSound
}

/** @experimental */
export interface ScheduledSound {
  /** Before its start: it never sounds. */
  stop(): void
  /** After its start: it fades to silence over `seconds`. */
  fade(seconds: number): void
}

/**
 * @experimental Schedules each syllable on the output's audio clock so it is
 * heard at its time plus the clock offset plus `presentationDelayMs` on the
 * host clock, the moment the canvas playhead presents that time, and never
 * earlier. The offset is learned as the canvas learns it. It takes the output
 * latency from a fresh timestamp pair per syllable, else from
 * `outputLatency`, never from both. A syllable more than 125 ms past its time
 * on the host clock is dropped. A cancel stops a sound before its start and
 * fades it after, and an id it doesn't know is ignored. An output that throws
 * throws from `render`, so the runtime detaches the renderer.
 */
export function createWebAudioRenderer(options: {
  readonly output: AudioOutput
  readonly now?: () => number
}): Renderer {
  const { output, now = () => performance.now() } = options
  let offset = Infinity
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
    if (performanceTime > 0 && contextTime !== undefined) {
      return contextTime + (due - performanceTime) / 1000
    }
    return output.currentTime + (due - at) / 1000 - (output.outputLatency ?? 0)
  }

  function play({ id, timeMs, payload }: SyllableEvent) {
    const due = timeMs + offset + presentationDelayMs
    const at = now()
    if (at - due > lateDropMs) return
    const start = Math.max(toAudioClock(due, at), output.currentTime)
    const sound = output.schedule(payload, start)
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
    capabilities: { channels: [] },
    render(frame, events) {
      offset = Math.min(offset, now() - frame.timeMs)
      for (const [id, { end }] of sounds) {
        if (end <= output.currentTime) sounds.delete(id)
      }
      for (const event of events) {
        if (event.kind === "syllable") play(event)
        else if (event.kind === "cancel") cancel(event.payload.target)
      }
    },
  }
}
