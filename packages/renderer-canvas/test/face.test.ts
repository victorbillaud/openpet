import { describe, expect, test } from "vitest"
import { drawFace, type FaceValues } from "../src/index.ts"
import { fakeContext, shapesOf, valuesOf } from "./fake-context.ts"

const rest: FaceValues = {
  "face.breath": 0,
  "face.eyeOpenness": 1,
  "face.mouthCurve": 0,
  "face.mouthOpenness": 0,
  "face.gazeX": 0,
  "face.gazeY": 0,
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

  test("deepens the mouth as it opens, from closed at rest", () => {
    const depths = [0, 0.3, 0.85, 1].map(
      (openness) => shapes({ "face.mouthOpenness": openness }).mouth.depth
    )
    expect(depths[0]).toBe(0)
    expect(depths).toEqual([...depths].sort((a, b) => a - b))
    expect(new Set(depths).size).toBe(depths.length)
  })

  test("draws a neutral closed mouth as a straight line", () => {
    const { mouth } = shapes({})
    expect(mouth.curve).toBe(0)
    expect(mouth.depth).toBe(0)
  })

  test("lifts the corners for a smile and lowers them for a frown, the lip's middle fixed", () => {
    const curves = [-1, -0.4, 0, 0.4, 1].map(
      (curve) => shapes({ "face.mouthCurve": curve }).mouth
    )
    for (const mouth of curves) expect(mouth.y).toBeCloseTo(curves[2]!.y, 12)
    const lifts = curves.map((mouth) => mouth.curve)
    expect(lifts).toEqual([...lifts].sort((a, b) => a - b))
    expect(lifts[0]).toBeLessThan(0)
    expect(lifts[4]).toBeGreaterThan(0)
    expect(lifts[4]).toBeCloseTo(-lifts[0]!, 12)
  })

  test("keeps the curve while the mouth opens", () => {
    const open = shapes({ "face.mouthCurve": 0.6, "face.mouthOpenness": 1 })
    const closed = shapes({ "face.mouthCurve": 0.6 })
    expect(open.mouth.curve).toBeCloseTo(closed.mouth.curve, 12)
    expect(open.mouth.depth).toBeGreaterThan(0)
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
      "face.mouthCurve": -0.35,
      "face.mouthOpenness": 0.85,
      "face.gazeX": -0.7,
      "face.gazeY": 0.3,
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

  test.each([-1, -0.4, 0.4, 1])(
    "moves both eyes together by gaze x %d, to the viewer's right when positive",
    (gaze) => {
      const before = shapes({}).eyes
      const after = shapes({ "face.gazeX": gaze }).eyes
      const moved = after[0].x - before[0].x
      expect(Math.sign(moved)).toBe(Math.sign(gaze))
      expect(after[1].x - before[1].x).toBeCloseTo(moved, 12)
      expect(after[0].y).toBe(before[0].y)
      expect(after[1].y).toBe(before[1].y)
    }
  )

  test.each([-1, -0.4, 0.4, 1])(
    "moves both eyes together by gaze y %d, up when positive",
    (gaze) => {
      const before = shapes({}).eyes
      const after = shapes({ "face.gazeY": gaze }).eyes
      const moved = after[0].y - before[0].y
      expect(Math.sign(moved)).toBe(-Math.sign(gaze))
      expect(after[1].y - before[1].y).toBeCloseTo(moved, 12)
      expect(after[0].x).toBe(before[0].x)
    }
  )

  test("keeps an eye at full gaze inside the head at every breath", () => {
    for (const breath of [0, 0.5, 1, 1.5]) {
      for (const gazeX of [-1, 1]) {
        for (const gazeY of [-1, 1]) {
          const calls = draw({
            "face.breath": breath,
            "face.gazeX": gazeX,
            "face.gazeY": gazeY,
          })
          const { head, eyes } = shapesOf(calls)
          const line = calls.find((call) => call.name === "stroke")!.lineWidth
          for (const eye of eyes) {
            for (let step = 0; step < 64; step++) {
              const angle = (step / 64) * 2 * Math.PI
              const px = eye.x + (eye.rx + line / 2) * Math.cos(angle)
              const py = eye.y + (eye.ry + line / 2) * Math.sin(angle)
              const inside =
                ((px - head.x) / head.rx) ** 2 + ((py - head.y) / head.ry) ** 2
              expect(inside).toBeLessThan(1)
            }
          }
        }
      }
    }
  })

  test("clears the canvas before each face", () => {
    const calls = draw({}, 300, 150)
    expect(calls[0]).toMatchObject({
      name: "clearRect",
      args: [0, 0, 300, 150],
    })
  })
})
