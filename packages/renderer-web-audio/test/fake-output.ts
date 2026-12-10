import {
  voiceDefaults,
  type AudioOutput,
  type AudioOutputState,
  type Note,
} from "../src/index.ts"

/** Which latency sources the output reports, as browsers differ. */
export type Reports =
  "pair and latency" | "pair" | "latency" | "empty pair and latency" | "neither"

export interface Scheduled {
  readonly note: Note
  /**
   * Its pitch in whole semitones from the default base pitch: at neutral
   * affect, the pitch step of its syllable.
   */
  readonly step: number
  /**
   * When it starts, in seconds on the audio clock: `note.startS`, or at once
   * if that has passed.
   */
  readonly start: number
  /** The host time it was scheduled at, in ms. */
  readonly scheduledAt: number
  /** The host time it is heard, in ms, unless it was stopped first. */
  readonly heardAt: number
  /** The host time of its `stop`, if it got one. */
  stoppedAt?: number
  /** The host time of its `fade`, if it got one. */
  fadedAt?: number
}

/**
 * An audio output on a virtual host clock. Its audio clock started at
 * `startMs` on the host clock, so the two clocks never agree, and what it
 * plays is heard `baseLatencyMs` plus `latencyMs` after its start. It reports
 * them as `baseLatency` and `outputLatency`, and its state starts running.
 * Its audio clock stops while its state isn't running, as an AudioContext's
 * does. Its timestamp pair is `pairLagMs` old, as a browser's is: Chrome's
 * trails by 0 to 5 ms and Firefox's by about 22 ms. It maps the present to
 * the sample heard now, or `pairAheadMs` past it. Once the output runs
 * again, its first two pairs are the last one from before, as on Safari 27.
 * A start in the past plays at once, as on an AudioContext. It throws on a
 * `stop` after a sound's start or a `fade` before it, which `ScheduledSound`
 * rules out. It logs `schedule`, `stop` and `fade` calls by each note's
 * `step`, and keeps each sound's stop and fade in `scheduled`.
 */
export function fakeOutput(
  options: {
    readonly latencyMs?: number
    readonly baseLatencyMs?: number
    readonly reports?: Reports
    readonly startMs?: number
    readonly pairLagMs?: number
    readonly pairAheadMs?: number
  } = {}
) {
  const {
    latencyMs = 0,
    baseLatencyMs = 0,
    reports = "pair and latency",
    startMs = 1234.5,
    pairLagMs = 5,
    pairAheadMs = 0,
  } = options
  const heardLatencyMs = baseLatencyMs + latencyMs
  let host = 0
  let state: AudioOutputState = "running"
  let timestampReads = 0
  let pausedMs = 0
  let pausedAt: number | undefined
  let stalePair = { contextTime: 0, performanceTime: 0 }
  let staleReads = 0
  const scheduled: Scheduled[] = []
  const log: string[] = []
  const currentTime = () => ((pausedAt ?? host) - startMs - pausedMs) / 1000
  const pair = () => ({
    contextTime:
      currentTime() - (heardLatencyMs + pairLagMs - pairAheadMs) / 1000,
    performanceTime: host - pairLagMs,
  })

  const output: AudioOutput = {
    get state() {
      return state
    },
    get currentTime() {
      return currentTime()
    },
    ...(reports.includes("latency") && {
      baseLatency: baseLatencyMs / 1000,
      outputLatency: latencyMs / 1000,
    }),
    ...(reports.includes("pair") && {
      getOutputTimestamp() {
        timestampReads++
        if (reports.startsWith("empty")) {
          return { contextTime: 0, performanceTime: 0 }
        }
        if (staleReads > 0) {
          staleReads--
          return stalePair
        }
        return pair()
      },
    }),
    schedule(note) {
      const step = Math.round(
        12 * Math.log2(note.pitchHz / voiceDefaults.basePitchHz)
      )
      log.push(`schedule ${step}`)
      const start = Math.max(note.startS, currentTime())
      const sound: Scheduled = {
        note,
        step,
        start,
        scheduledAt: host,
        heardAt: startMs + pausedMs + start * 1000 + heardLatencyMs,
      }
      scheduled.push(sound)
      return {
        stop() {
          if (currentTime() >= start) {
            throw new Error(`stop ${step} after its start`)
          }
          log.push(`stop ${step}`)
          sound.stoppedAt = host
        },
        fade(seconds) {
          if (currentTime() < start) {
            throw new Error(`fade ${step} before its start`)
          }
          log.push(`fade ${step} ${seconds}`)
          sound.fadedAt = host
        },
      }
    },
  }

  return {
    output,
    now: () => host,
    /** Moves the host clock to `ms`. */
    at(ms: number) {
      host = ms
    },
    setState(next: AudioOutputState) {
      if (state === "running" && next !== "running") {
        stalePair = pair()
        pausedAt = host
      } else if (pausedAt !== undefined && next === "running") {
        pausedMs += host - pausedAt
        pausedAt = undefined
        staleReads = 2
      }
      state = next
    },
    scheduled,
    log,
    timestampReads: () => timestampReads,
    currentTime,
  }
}
