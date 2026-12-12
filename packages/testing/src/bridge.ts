import type { LifecycleEvent } from "@openpet/core"

/**
 * @experimental Assert each state and event pair with check. For each cut,
 * run a fresh bridge and pass send to the runtime at the receiving end.
 */
export async function bridgeConformance<State, Event, Input>({
  states,
  events,
  check,
  script,
  run,
}: {
  readonly states: readonly State[]
  readonly events: readonly Event[]
  check(state: State, event: Event): void | Promise<void>
  readonly script: readonly Input[]
  run(
    stream: AsyncIterable<Input>,
    send: (event: LifecycleEvent) => void
  ): Promise<void>
}): Promise<void> {
  for (const state of states) {
    for (const event of events) await check(state, event)
  }

  for (let count = 0; count <= script.length; count++) {
    for (const exit of ["disconnect", "abort", "error"]) {
      const open = new Map<string | undefined, string>()
      const endings: LifecycleEvent[] = []
      const failure = new Error(exit)
      if (exit === "abort") failure.name = "AbortError"
      let cut = false
      async function* transport() {
        yield* script.slice(0, count)
        cut = true
        if (exit !== "disconnect") throw failure
      }
      const send = (event: LifecycleEvent) => {
        if (cut) {
          endings.push(event)
          return
        }
        if (event.type === "session.start") {
          open.clear()
          return
        }
        const { type, agent, id } = event
        if (type === "turn.started") open.set(agent, id)
        else if (type.startsWith("turn.") && open.get(agent) === id)
          open.delete(agent)
      }

      const where = `${exit} after ${count} events`
      let rethrown = false
      try {
        await run(transport(), send)
      } catch (error) {
        if (error !== failure) throw error
        rethrown = true
      }
      if (!cut) throw new Error(`Bridge stopped before ${where}`)
      if (exit !== "disconnect" && !rethrown)
        throw new Error(`Bridge swallowed ${where}`)
      const expected = exit === "error" ? "turn.failed" : "turn.cancelled"
      for (const event of endings) {
        if (event.type !== expected || open.get(event.agent) !== event.id) {
          throw new Error(`Unexpected ${event.type} on ${where}`)
        }
        open.delete(event.agent)
      }
      if (open.size)
        throw new Error(
          `Open turns on ${where}: ${[...open.values()].join(", ")}`
        )
    }
  }
}
