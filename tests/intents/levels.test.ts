import type { Creature } from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { allEmotions, declaring, farthest, feel, run, type Run } from "./log.ts"

describe.each([0.5, 2])("at expressiveness %d", (expressiveness) => {
  const subject: Creature = declaring(allEmotions, {
    ...creature,
    character: { ...creature.character!, expressiveness },
  })
  let quiet: Run
  beforeAll(() => {
    quiet = run(subject, 4)
  })

  test.each(allEmotions)(
    "%s moves the affect less slightly than clearly, and less clearly than strongly",
    (emotion) => {
      const [slightly, clearly, strongly] = (
        ["slightly", "clearly", "strongly"] as const
      ).map((level) =>
        farthest(run(subject, 4, [[0.5, feel(emotion, level)]]), quiet)
      )
      expect(slightly).toBeGreaterThan(0)
      expect(slightly).toBeLessThan(clearly!)
      expect(clearly).toBeLessThan(strongly!)
    }
  )
})
