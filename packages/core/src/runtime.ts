import { contractVersion, type Renderer } from "@openpet/contract"
import type { ShownText } from "./babble.ts"
import { createState, step, type Creature, type Presence } from "./engine.ts"
import { lifecycleEventTypes, type LifecycleEvent } from "./events.ts"
import type { Intent } from "./intents.ts"
import { defaultTickHz, msToTicks } from "./time.ts"

/**
 * @experimental Provisional: a gap longer than this is skipped, never
 * simulated. A shorter one, such as a throttled background tab, is caught up.
 */
const longGapMs = 2000

const bareEnd: ShownText = Object.freeze({ units: 0, ended: true })

const nonEmpty = (value: unknown) => typeof value === "string" && value !== ""

function copyOf(event: LifecycleEvent): LifecycleEvent {
  if (typeof event !== "object" || event === null) {
    throw new TypeError("A lifecycle event must be an object.")
  }
  const { type } = event
  if (!lifecycleEventTypes.includes(type)) {
    throw new TypeError(`${String(type)} isn't a lifecycle event type.`)
  }
  if (type === "session.start") return Object.freeze({ type })
  const { id, agent } = event
  if (!nonEmpty(id)) {
    throw new TypeError(`A ${type} event's id must be a non-empty string.`)
  }
  if (agent !== undefined && !nonEmpty(agent)) {
    throw new TypeError(`A ${type} event's agent must be a non-empty string.`)
  }
  return Object.freeze(agent === undefined ? { type, id } : { type, id, agent })
}

/** @experimental */
export interface Runtime {
  readonly tickHz: number
  /** Runs every tick due by `now`, a reading of the host's monotonic clock in ms. */
  advance(now: number): void
  /**
   * Queues a copy of the event's known fields for the next tick. Throws a
   * TypeError on a malformed event: a bridge that sends one has a bug, and
   * the engine can't guess what it meant. A duplicate isn't malformed: the
   * engine ignores it.
   */
  send(event: LifecycleEvent): void
  /** The last level reported before a tick wins. Repeats have no effect. */
  presence(value: Presence): void
  /** Queues an intent for the next tick. It carries no timing. */
  express(intent: Intent): void
  /**
   * Reports the UTF-16 code units of the stripped text shown since the last
   * call, a whole number from 0, for the next tick.
   */
  showText(codeUnits: number): void
  /** Reports that the text shown has ended, for the next tick. */
  endText(): void
  /**
   * The user's Stop, a hard cut on the next tick. It drops the intents and
   * the text shown queued before it, ends included, and keeps what comes
   * after it. On its tick the engine cancels the syllables timed at that tick
   * or later, ends the open text with no closing figure, and drops a waiting
   * look and a clip picked but not yet started. A clip already showing, the
   * mood and memory are kept.
   */
  interrupt(): void
}

/**
 * @experimental Owns engine time and dispatches every frame, with its tick's
 * events, to every renderer.
 * Events sent and intents expressed between two ticks reach the engine at the
 * next tick, in the order they came, intents after events. The text shown
 * between two ticks reaches the next one too, summed between its ends. A
 * `session.start` drops the intents expressed and the text shown before it,
 * so none outlives the session's reset. A skipped gap drops the intents and
 * the code units shown, so none fires long after its text, and keeps one
 * bare end if it dropped any end, so the next text shown is a new one. An
 * interrupt drops both, ends included, since the engine ends the text itself.
 * A renderer that throws is detached and reported once to `onRendererError`,
 * after the frame has reached every other renderer. The other renderers and
 * the engine keep running. It throws if a renderer states another contract
 * version than its own, or none.
 */
export function createRuntime(options: {
  readonly creature: Creature
  readonly seed: number
  readonly tickHz?: number
  readonly renderers: readonly Renderer[]
  readonly onRendererError?: (error: unknown, renderer: Renderer) => void
}): Runtime {
  const { creature, onRendererError, tickHz = defaultTickHz } = options
  if (new Set(options.renderers).size !== options.renderers.length) {
    throw new Error("A renderer is attached twice.")
  }
  for (const { contract } of options.renderers) {
    if (contract !== contractVersion) {
      throw new Error(
        `A renderer states contract version ${contract}, but this runtime gives ${contractVersion}.`
      )
    }
  }
  let renderers = options.renderers
  const longGap = msToTicks(longGapMs, tickHz)
  let state = createState(creature, { seed: options.seed, tickHz })
  let origin: number | undefined
  let skipped = 0
  let presence = state.presence
  let pending: LifecycleEvent[] = []
  let expressed: Intent[] = []
  let shown: ShownText[] = []
  let interrupted = false
  const open = () => shown.at(-1)?.ended === false

  return {
    tickHz,
    presence(value) {
      if (value !== "here" && value !== "away" && value !== "unsure") {
        throw new TypeError("Presence must be here, away or unsure.")
      }
      presence = value
    },
    send(event) {
      const copy = copyOf(event)
      if (copy.type === "session.start") {
        expressed = []
        shown = []
      }
      pending.push(copy)
    },
    express(intent) {
      expressed.push(Object.freeze({ ...intent }))
    },
    showText(codeUnits) {
      if (!(Number.isSafeInteger(codeUnits) && codeUnits >= 0)) {
        throw new RangeError(
          `Shown code units must be a whole number from 0, not ${codeUnits}.`
        )
      }
      if (codeUnits === 0) return
      const units = open() ? shown.pop()!.units : 0
      shown.push(Object.freeze({ units: units + codeUnits, ended: false }))
    },
    endText() {
      const units = open() ? shown.pop()!.units : 0
      shown.push(Object.freeze({ units, ended: true }))
    },
    interrupt() {
      expressed = []
      shown = []
      interrupted = true
    },
    advance(now) {
      if (!Number.isFinite(now)) return
      origin ??= now
      const elapsed = Math.floor(((now - origin) * tickHz) / 1000)
      const behind = elapsed - skipped + 1 - state.tick
      let skippedTicks = behind > longGap ? behind - 1 : 0
      skipped += skippedTicks
      if (skippedTicks > 0) {
        expressed = []
        shown = shown.some(({ ended }) => ended) ? [bareEnd] : []
      }
      while (state.tick <= elapsed - skipped) {
        const next = step(creature, state, {
          ...(presence === state.presence ? {} : { presence }),
          events: pending,
          intents: expressed,
          shown: Object.freeze(shown),
          skippedTicks,
          ...(interrupted ? { interrupted } : {}),
        })
        pending = []
        expressed = []
        shown = []
        skippedTicks = 0
        interrupted = false
        state = next.state
        const failures: [Renderer, unknown][] = []
        for (const renderer of renderers) {
          try {
            renderer.render(next.frame, next.events)
          } catch (error) {
            failures.push([renderer, error])
          }
        }
        if (failures.length === 0) continue
        renderers = renderers.filter(
          (attached) => !failures.some(([failed]) => failed === attached)
        )
        for (const [renderer, error] of failures) {
          onRendererError?.(error, renderer)
        }
      }
    },
  }
}
