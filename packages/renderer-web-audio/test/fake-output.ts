import type { Syllable } from "@openpet/contract"
import type { AudioOutput } from "../src/index.ts"

const startMs = 1234.5

/** Which latency sources the output reports, as browsers differ. */
export type Reports =
  "pair and latency" | "pair" | "latency" | "empty pair and latency" | "neither"

export interface Scheduled {
  readonly syllable: Syllable
  /** The start it was given, in seconds on the audio clock. */
  readonly when: number
  /** The host time it was scheduled at, in ms. */
  readonly scheduledAt: number
  /** The host time it is heard, in ms, unless it was stopped first. */
  readonly heardAt: number
}

/**
 * An audio output on a virtual host clock. Its audio clock started at
 * `startMs` on the host clock, so the two clocks never agree, and what it
 * plays is heard `latencyMs` after its start. A start in the past plays at
 * once, as on an AudioContext. It throws on a `stop` after a sound's start
 * or a `fade` before it, which `ScheduledSound` rules out. It logs
 * `schedule`, `stop` and `fade` calls by the syllable's pitch step.
 */
export function fakeOutput(
  options: {
    readonly latencyMs?: number
    readonly reports?: Reports
  } = {}
) {
  const { latencyMs = 0, reports = "pair and latency" } = options
  let host = 0
  let timestampReads = 0
  const scheduled: Scheduled[] = []
  const log: string[] = []
  const currentTime = () => (host - startMs) / 1000

  const output: AudioOutput = {
    get currentTime() {
      return currentTime()
    },
    ...(reports.includes("latency") && { outputLatency: latencyMs / 1000 }),
    ...(reports.includes("pair") && {
      getOutputTimestamp() {
        timestampReads++
        return reports.startsWith("empty")
          ? { contextTime: 0, performanceTime: 0 }
          : {
              contextTime: currentTime() - latencyMs / 1000,
              performanceTime: host,
            }
      },
    }),
    schedule(syllable, when) {
      const step = syllable.pitchStep
      log.push(`schedule ${step}`)
      const start = Math.max(when, currentTime())
      scheduled.push({
        syllable,
        when,
        scheduledAt: host,
        heardAt: startMs + start * 1000 + latencyMs,
      })
      return {
        stop() {
          if (currentTime() >= start) {
            throw new Error(`stop ${step} after its start`)
          }
          log.push(`stop ${step}`)
        },
        fade(seconds) {
          if (currentTime() < start) {
            throw new Error(`fade ${step} before its start`)
          }
          log.push(`fade ${step} ${seconds}`)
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
    scheduled,
    log,
    timestampReads: () => timestampReads,
    currentTime,
  }
}
