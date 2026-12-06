import { readFileSync } from "node:fs"
import { faceProfile } from "@openpet/contract"
import type { FaceValues } from "@openpet/renderer-canvas"
import { describe, expect, test } from "vitest"
import { type FoxPose, foxPose, restPose } from "../../demos/web/fox/pose.ts"

const rest: FaceValues = {
  "face.breath": 0,
  "face.eyeOpenness": 1,
  "face.mouthCurve": 0,
  "face.mouthOpenness": 0,
  "face.gazeX": 0,
  "face.gazeY": 0,
}
const channels = Object.keys(rest) as (keyof FaceValues)[]
const pose = (changes: Partial<FaceValues>) => foxPose({ ...rest, ...changes })
const degrees = (angle: number) => (angle * Math.PI) / 180

const fields = (p: FoxPose) => ({
  ...p,
  pupil: undefined,
  pupilX: p.pupil[0],
  pupilY: p.pupil[1],
})

describe("the fox's pose from the face channels", () => {
  test("is the rest pose at the face's rest", () => {
    expect(foxPose(rest)).toEqual(restPose)
  })

  test("closes the upper lid as the eye closes, and only then", () => {
    expect(pose({ "face.eyeOpenness": 0 }).lidUpper).toBe(1)
    expect(pose({ "face.eyeOpenness": 0.5 }).lidUpper).toBe(0.5)
    expect(pose({ "face.eyeOpenness": 1 }).lidUpper).toBe(0)
  })

  test("smiles with one arc, corners up, cheeks and lower lids lifted", () => {
    expect(pose({ "face.mouthCurve": 1 })).toMatchObject({
      mouthCorner: 1,
      mouthDip: 0,
      cheekLift: 1,
      lidLower: 1,
    })
  })

  test("frowns with one arc, corners down, and lifts neither cheeks nor lower lids", () => {
    expect(pose({ "face.mouthCurve": -1 })).toMatchObject({
      mouthCorner: -1,
      mouthDip: 0,
      cheekLift: 0,
      lidLower: 0,
    })
  })

  test("opens the mouth without touching the eyes", () => {
    const open = pose({ "face.mouthOpenness": 1 })
    expect(open.mouthOpen).toBe(1)
    expect(open.lidUpper).toBe(restPose.lidUpper)
    expect(open.lidLower).toBe(restPose.lidLower)
  })

  test("never jumps as a channel sweeps its range", () => {
    const step = 0.01
    for (const channel of channels) {
      const [min, max] = faceProfile.channels[channel].range
      const count = Math.round((max - min) / step)
      let before = fields(pose({ [channel]: min }))
      for (let i = 1; i <= count; i++) {
        const after = fields(pose({ [channel]: min + i * step }))
        for (const [key, value] of Object.entries(after)) {
          if (value === undefined) continue
          const previous = before[key as keyof typeof before] as number
          expect(
            Math.abs(value - previous),
            `${key} at ${channel} ${min + i * step}`
          ).toBeLessThanOrEqual(step + 1e-9)
        }
        before = after
      }
    }
  })

  test("holds an out-of-range channel at its nearest limit", () => {
    for (const channel of channels) {
      const [min, max] = faceProfile.channels[channel].range
      expect(pose({ [channel]: min - 0.5 }), `${channel} low`).toEqual(
        pose({ [channel]: min })
      )
      expect(pose({ [channel]: max + 0.5 }), `${channel} high`).toEqual(
        pose({ [channel]: max })
      )
    }
  })

  test("never moves the brows: its keys are exactly the shader's Pose members, and none is a brow", () => {
    const shader = readFileSync(
      new URL("../../demos/web/fox/fox.wgsl", import.meta.url),
      "utf8"
    )
    const struct = /struct Pose \{([^}]*)\}/.exec(shader)?.[1] ?? ""
    const members = [...struct.matchAll(/^\s*(\w+):/gm)].flatMap(([, name]) =>
      name ? [name] : []
    )
    for (const values of [rest, { ...rest, "face.mouthCurve": 1 }]) {
      expect(Object.keys(foxPose(values)).sort()).toEqual(members.sort())
    }
    expect(members.filter((name) => /brow/i.test(name))).toEqual([])
  })

  test("turns the head and the pupils the way the gaze goes, at once", () => {
    const right = pose({ "face.gazeX": 1 })
    expect(right.pupil).toEqual([1, 0])
    expect(right.headYaw).toBeCloseTo(degrees(8), 12)
    expect(pose({ "face.gazeX": -1 }).headYaw).toBeCloseTo(-degrees(8), 12)

    const up = pose({ "face.gazeY": 1 })
    expect(up.pupil).toEqual([0, 1])
    expect(up.headPitch).toBeCloseTo(degrees(5), 12)
    expect(pose({ "face.gazeY": -1 }).headPitch).toBeCloseTo(-degrees(5), 12)

    pose({ "face.gazeX": -1, "face.gazeY": -1 })
    expect(pose({ "face.gazeX": 1 })).toEqual(right)
  })
})
