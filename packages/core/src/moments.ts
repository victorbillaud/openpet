import type { LifecycleEvent } from "./events.ts"
import { msToTicks } from "./time.ts"
import type { Tracked } from "./work.ts"

type EventType = LifecycleEvent["type"]

/**
 * @experimental What a fact is about: an observed event a moment counts, a
 * moment that fired, a moment cooling down, a reaction selection played,
 * which pauses selection and `do`, a clip a `do` played, which pauses `do`
 * only, or a syllable babble planned, which pauses babble only. A moment's
 * fact means it fired recently, not that it is true now.
 */
export type FactKey =
  | { readonly kind: "event"; readonly name: EventType }
  | { readonly kind: "moment"; readonly name: string }
  | { readonly kind: "cooldown"; readonly name: string }
  | { readonly kind: "reaction"; readonly name: string }
  | { readonly kind: "do"; readonly name: string }
  | { readonly kind: "spoke" }

/** @experimental Something the creature remembers, kept in the engine state. */
export interface Fact {
  readonly key: FactKey
  /** The agent of the event that wrote it, missing for the root agent. */
  readonly agent?: string
  /** The id of the event that wrote it, when it has one. */
  readonly cause?: string
  /** The place among all the events the run has seen of the event that wrote it. */
  readonly order?: number
  /** The lived tick at which it is gone. */
  readonly until: number
}

/**
 * @experimental A named moment. When an event of type `on` arrives and the
 * live facts of `counts` from that event's agent, its own included, reach
 * `atLeast`, it fires, then can't fire again for `cooldownMs` of lived
 * time, at least one tick. That it fired recently is a fact of its own, which
 * lasts `memoryDefaults.factMs` whatever the cooldown. Only observed
 * lifecycle events fire it.
 */
export interface Moment {
  readonly on: EventType
  readonly counts: EventType
  readonly atLeast: number
  readonly cooldownMs: number
  /**
   * Ends the affect of the events it counted, and forgets them. It then
   * counts only the facts that arrived before the start its event ends, so a
   * tool that started before a failure never releases it, and an end with no
   * open start counts nothing.
   */
  readonly releases?: true
}

/** @experimental The moments a creature declares, by name. */
export type Moments = Readonly<Record<string, Moment>>

export const memoryDefaults = Object.freeze({
  /** Provisional: the first success after an error comes by 18.5 s at p90 (agent-integration rates). Valve's "just said" facts last a median 20 s in L4D2 (motion-and-feel knowledge), an analogy only: those are perception-bound, this follows the agent's pace. No source for the gap between failures in a streak. */
  factMs: 20_000,
  /** Provisional, from the slice 8a grill (decision 8): a flood cap. Memory keeps its newest 64 facts of events. The other facts are bounded by their keys. */
  maxFacts: 64,
})

/**
 * Forgets the facts gone by `now`, the lived tick, in one step however long the
 * gap before it. Then, for each event in order, remembers it if a moment counts
 * its type, in place of a fact of the same type, agent and id, past
 * `memoryDefaults.maxFacts` in place of the oldest fact of an event, and fires
 * the moments it reaches, in name order. On the tick after a skipped gap,
 * `waking`, events write no fact, so they fire nothing, but `session.start`
 * still clears memory. A duplicate start writes nothing and fires nothing.
 * Returns the facts that releasing moments forgot, so the affect can end what
 * they caused, and the moments that fired, in firing order.
 */
export function stepMemory(
  memory: readonly Fact[],
  moments: Moments,
  tracked: readonly Tracked[],
  waking: boolean,
  now: number,
  tickHz: number,
  work: { count: number }
): {
  memory: readonly Fact[]
  released: readonly Fact[]
  fired: readonly string[]
} {
  let facts = memory.filter((fact) => {
    work.count++
    return fact.until > now
  })
  const released: Fact[] = []
  const fired: string[] = []
  const names = Object.keys(moments).sort()
  work.count += names.length
  const counted = new Set(names.map((name) => moments[name]!.counts))
  const factTicks = msToTicks(memoryDefaults.factMs, tickHz)
  for (const { event, order, start, duplicate } of tracked) {
    work.count++
    if (event.type === "session.start") {
      facts = []
      released.length = 0
      fired.length = 0
    }
    if (waking || duplicate) continue
    const { agent } = "id" in event ? event : { agent: undefined }
    const cause = "id" in event ? { cause: event.id } : {}
    const ofAgent = agent === undefined ? {} : { agent }
    if (counted.has(event.type)) {
      facts = [
        ...facts.filter((fact) => {
          work.count++
          return !(
            fact.key.kind === "event" &&
            fact.key.name === event.type &&
            fact.agent === agent &&
            fact.cause === cause.cause
          )
        }),
        {
          key: { kind: "event", name: event.type },
          ...ofAgent,
          ...cause,
          order,
          until: now + factTicks,
        },
      ]
      const remembered = facts.filter(({ key }) => key.kind === "event")
      work.count += facts.length
      if (remembered.length > memoryDefaults.maxFacts) {
        facts = facts.filter((fact) => fact !== remembered[0])
        work.count += facts.length
      }
    }
    for (const name of names) {
      work.count++
      const moment = moments[name]!
      if (moment.on !== event.type) continue
      const cooling = facts.some(
        ({ key }) => key.kind === "cooldown" && key.name === name
      )
      if (cooling) continue
      const remembered = facts.filter(
        (fact) =>
          fact.key.kind === "event" &&
          fact.key.name === moment.counts &&
          fact.agent === agent &&
          (!moment.releases ||
            (start !== undefined && fact.order! < start.order))
      )
      work.count += facts.length * 2
      if (remembered.length < moment.atLeast) continue
      fired.push(name)
      work.count += facts.length
      facts = [
        ...facts.filter(
          ({ key }) => !(key.kind === "moment" && key.name === name)
        ),
        { key: { kind: "moment", name }, ...cause, until: now + factTicks },
        {
          key: { kind: "cooldown", name },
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
  return { memory: facts, released, fired }
}
