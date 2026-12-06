import type { Creature } from "@openpet/core"
import { inputsOf, type Fixture } from "../../tests/replay/inputs.ts"
import { lanes } from "../lanes.ts"
import { isDue } from "./play.ts"

export interface Mark {
  readonly atMs: number
  /** Its index in `lanes`. */
  readonly row: number
  readonly label: string
}

/** In time order, which the timeline relies on. Inputs with no row are left out. */
export function marksOf(creature: Creature, fixture: Fixture): Mark[] {
  return inputsOf(creature, fixture).inputs.flatMap(({ atMs, input }) => {
    const [type, label] = input.event
      ? [input.event.type, input.event.type]
      : [
          input.intent.verb,
          input.intent.verb === "feel"
            ? `feel ${input.intent.emotion} ${input.intent.level}`
            : `look ${input.intent.target}`,
        ]
    const row = lanes.indexOf(type)
    return row === -1 ? [] : [{ atMs, row, label }]
  })
}

export const passedCount = (marks: readonly Mark[], elapsedMs: number) =>
  marks.filter(({ atMs }) => isDue(atMs, elapsedMs)).length

export const describeMark = (mark: Mark, durationMs: number) =>
  `${mark.label} at ${clockFor(durationMs)(mark.atMs)}`

export function playheadAt(
  elapsedMs: number,
  durationMs: number
): { readonly fraction: number; readonly clock: string } {
  const atMs = Math.min(elapsedMs, durationMs)
  const clock = clockFor(durationMs)
  return {
    fraction: atMs / durationMs,
    clock: `${clock(atMs)} / ${clock(durationMs)}`,
  }
}

function clockFor(durationMs: number): (ms: number) => string {
  const hours = durationMs >= 3_600_000
  return (ms) => {
    const seconds = Math.floor(ms / 1000)
    const ss = String(seconds % 60).padStart(2, "0")
    if (!hours) return `${Math.floor(seconds / 60)}:${ss}`
    const mm = String(Math.floor(seconds / 60) % 60).padStart(2, "0")
    return `${Math.floor(seconds / 3600)}:${mm}:${ss}`
  }
}
