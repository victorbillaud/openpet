import type { Creature } from "@openpet/core"
import {
  inputsOf,
  type Fixture,
  type Input,
} from "../../tests/replay/inputs.ts"
import { labelOf, lanes } from "../lanes.ts"

export interface Mark {
  readonly atMs: number
  /** Its index in `lanes`. */
  readonly row: number
  readonly label: string
}

/** In time order, which the timeline relies on. Inputs with no row are left out. */
export function marksOf(creature: Creature, fixture: Fixture): Mark[] {
  return inputsOf(creature, fixture).inputs.flatMap(({ atMs, input }) => {
    const row = rowOf(input)
    const label = input.event
      ? input.event.type
      : input.intent
        ? labelOf(input.intent)
        : "interrupt" in input
          ? "interrupt"
          : "text"
    return row === -1 ? [] : [{ atMs, row, label }]
  })
}

/** Its index in `lanes`, or -1 when the input gets no mark. */
export function rowOf(input: Input): number {
  return lanes.indexOf(
    input.event
      ? input.event.type
      : input.intent
        ? input.intent.verb
        : "interrupt" in input
          ? "interrupt"
          : "text"
  )
}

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
