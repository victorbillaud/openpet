import { expect, test } from "vitest"
import { bridgeConformance } from "../src/index.ts"

const cases = {
  states: ["idle", "active"],
  events: ["start", "finish"],
  script: ["a", "b"],
}

function checkBridge(fault?: "leak" | "wrong" | "extra" | "swallow" | "early") {
  const cells: string[] = []
  const exits: string[] = []
  const check = async () =>
    bridgeConformance({
      ...cases,
      check(state, event) {
        cells.push(state + " " + event)
      },
      async run(stream, send) {
        if (fault === "early") return
        const open: string[] = []
        let reason = "disconnect"
        try {
          for await (const agent of stream) {
            open.push(agent)
            send({ type: "turn.started", agent, id: "x" })
          }
        } catch (error) {
          reason =
            error instanceof Error && error.name === "AbortError"
              ? "abort"
              : "error"
          if (fault !== "swallow") throw error
        } finally {
          exits.push(open.join("") + " " + reason)
          if (fault === "extra") open.push("c")
          for (const agent of open) {
            if (fault === "leak" && agent === "b") continue
            const type =
              fault === "wrong" || reason === "error"
                ? "turn.failed"
                : "turn.cancelled"
            send({ type, agent, id: "x" })
          }
        }
      },
    })
  return { check, cells, exits }
}

test("every table cell and every prefix on all three exits", async () => {
  const { check, cells, exits } = checkBridge()
  await check()
  expect(cells.sort()).toEqual([
    "active finish",
    "active start",
    "idle finish",
    "idle start",
  ])
  expect(exits.sort()).toEqual(
    ["", "a", "ab"].flatMap((prefix) =>
      ["abort", "disconnect", "error"].map((exit) => prefix + " " + exit)
    )
  )
})

test.each(["leak", "wrong", "extra", "swallow", "early"] as const)(
  "rejects a broken bridge (%s)",
  async (fault) => {
    await expect(checkBridge(fault).check()).rejects.toThrow(
      fault === "early" ? /stopped before/ : /turn|swallowed|Unexpected/
    )
  }
)

test("awaits the table oracle", async () => {
  await expect(
    bridgeConformance({
      ...cases,
      async check() {
        throw Error("wrong cell")
      },
      async run() {},
    })
  ).rejects.toThrow("wrong cell")
})
