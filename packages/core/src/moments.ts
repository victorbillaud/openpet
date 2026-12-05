import type { LifecycleEvent } from "./events.ts"
import { msToTicks } from "./time.ts"

type EventType = LifecycleEvent["type"]

/**
 * @experimental What a fact is about: an observed event a moment counts, or a
 * moment that fired. A moment's fact means it fired recently, not that it is
 * true now.
 */
export type FactKey =
  | { readonly kind: "event"; readonly name: EventType }
  | { readonly kind: "moment"; readonly name: string }

/** @experimental Something the creature remembers, kept in the engine state. */
export interface Fact {
  readonly key: FactKey
  /** The id of the event that wrote it, when it has one. */
  readonly cause?: string
  /** The lived tick at which it is gone. */
  readonly until: number
}

/**
 * @experimental A named moment. When an event of type `on` arrives and the
 * live facts of `counts`, that event's own included, reach `atLeast`, it
 * fires, then can't fire again for `cooldownMs` of lived time, at least one
 * tick. Only observed lifecycle events fire it.
 */
export interface Moment {
  readonly on: EventType
  readonly counts: EventType
  readonly atLeast: number
  readonly cooldownMs: number
  /** Ends the affect of the events it counted, and forgets them. */
  readonly releases?: true
}

/** @experimental The moments a creature declares, by name. */
export type Moments = Readonly<Record<string, Moment>>

export const memoryDefaults = Object.freeze({
  /** Provisional: the first success after an error comes by 18.5 s at p90 (agent-integration rates). Valve's "just said" facts last a median 20 s in L4D2 (motion-and-feel knowledge), an analogy only: those are perception-bound, this follows the agent's pace. No source for the gap between failures in a streak. */
  factMs: 20_000,
})

/**
 * Forgets the facts gone by `now`, the lived tick, in one step however long
 * the gap before it. Then, for each event in order, remembers it if a moment
 * counts its type and fires the moments it reaches, in name order. Returns
 * the facts that releasing moments forgot, so the affect can end what they
 * caused.
 */
export function stepMemory(
  memory: readonly Fact[],
  moments: Moments,
  events: readonly LifecycleEvent[],
  now: number,
  tickHz: number,
  work: { count: number }
): { memory: readonly Fact[]; released: readonly Fact[] } {
  let facts = memory.filter((fact) => {
    work.count++
    return fact.until > now
  })
  const released: Fact[] = []
  const names = Object.keys(moments).sort()
  work.count += names.length
  const counted = new Set(names.map((name) => moments[name]!.counts))
  const factTicks = msToTicks(memoryDefaults.factMs, tickHz)
  for (const event of events) {
    work.count++
    if (event.type === "session.start") {
      facts = []
      released.length = 0
    }
    const cause = "id" in event ? { cause: event.id } : {}
    if (counted.has(event.type)) {
      facts = [
        ...facts,
        {
          key: { kind: "event", name: event.type },
          ...cause,
          until: now + factTicks,
        },
      ]
    }
    for (const name of names) {
      work.count++
      const moment = moments[name]!
      if (moment.on !== event.type) continue
      const cooling = facts.some(
        ({ key }) => key.kind === "moment" && key.name === name
      )
      if (cooling) continue
      const remembered = facts.filter(
        ({ key }) => key.kind === "event" && key.name === moment.counts
      )
      work.count += facts.length * 2
      if (remembered.length < moment.atLeast) continue
      facts = [
        ...facts,
        {
          key: { kind: "moment", name },
          ...cause,
          until: now + msToTicks(moment.cooldownMs, tickHz),
        },
      ]
      if (moment.releases) {
        released.push(...remembered)
        facts = facts.filter((fact) => !remembered.includes(fact))
        work.count += facts.length * remembered.length
      }
    }
  }
  return { memory: facts, released }
}
