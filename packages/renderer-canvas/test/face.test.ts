import { describe, expect, test } from "vitest"
import { drawFace, type FaceValues } from "../src/index.ts"
import { fakeContext, shapesOf, valuesOf } from "./fake-context.ts"

const rest: FaceValues = {
  "face.breath": 0,
  "face.eyeOpenness": 1,
  "face.mouthOpenness": 0,
}

function draw(values: Partial<FaceValues>, width = 200, height = 200) {
  const { context, calls } = fakeContext(width, height)
  drawFace(context, { ...rest, ...values })
  return calls
}

const shapes = (values: Partial<FaceValues>) => shapesOf(draw(values))

describe("the canvas face", () => {
  test.each([0, 0.3, 0.5, 1])(
    "draws eye openness %d as the eyes' height",
    (openness) => {
      const { eyes } = shapes({ "face.eyeOpenness": openness })
      const open = shapes({}).eyes
      expect(eyes[0].ry).toBeCloseTo(open[0].ry * openness, 12)
      expect(eyes[1].ry).toBe(eyes[0].ry)
    }
  )

  test("draws closed eyes as a lid line", () => {
    const calls = draw({ "face.eyeOpenness": 0 })
    const eyes = calls
      .map((call, i) => [call, i] as const)
      .filter(([call]) => call.name === "ellipse")
      .slice(1)
    for (const [eye, i] of eyes) {
      expect(eye.args[3]).toBe(0)
      const stroke = calls.slice(i).find((call) => call.name === "stroke")
      expect(stroke?.lineWidth).toBeGreaterThan(0)
    }
  })

  test("deepens the mouth as it opens, from a small smile at rest", () => {
    const depths = [0, 0.3, 0.85, 1].map(
      (openness) => shapes({ "face.mouthOpenness": openness }).mouth.depth
    )
    expect(depths[0]).toBeGreaterThan(0)
    expect(depths).toEqual([...depths].sort((a, b) => a - b))
    expect(new Set(depths).size).toBe(depths.length)
  })

  test.each([0.5, 1, 2])(
    "grows taller than wider with breath %d, its bottom fixed",
    (breath) => {
      const before = shapes({}).head
      const after = shapes({ "face.breath": breath }).head
      expect(after.y + after.ry).toBeCloseTo(before.y + before.ry, 12)
      expect(after.ry / before.ry).toBeGreaterThan(after.rx / before.rx)
      expect(after.rx).toBeGreaterThan(before.rx)
    }
  )

  test("lifts the eyes and the mouth with the breath", () => {
    const before = shapes({})
    const after = shapes({ "face.breath": 1 })
    expect(after.eyes[0].y).toBeLessThan(before.eyes[0].y)
    expect(after.mouth.y).toBeLessThan(before.mouth.y)
  })

  test("reads back the values it draws", () => {
    const values = {
      "face.breath": 1.4,
      "face.eyeOpenness": 0.26,
      "face.mouthOpenness": 0.85,
    }
    const read = valuesOf(draw(values))
    for (const [channel, value] of Object.entries(values)) {
      expect(read[channel as keyof FaceValues]).toBeCloseTo(value, 9)
    }
  })

  test("centers on the canvas's shorter side", () => {
    const wide = shapesOf(draw({}, 400, 200))
    const square = shapesOf(draw({}, 200, 200))
    expect(wide.head.x).toBe(200)
    expect(wide.head.rx).toBe(square.head.rx)
    expect(wide.head.y).toBe(square.head.y)
  })

  test("clears the canvas before each face", () => {
    const calls = draw({}, 300, 150)
    expect(calls[0]).toMatchObject({
      name: "clearRect",
      args: [0, 0, 300, 150],
    })
  })
})
