import { faceProfile } from "@openpet/core"
import { expect, test } from "vitest"
import {
  blink,
  breathing,
  brighten,
  relief,
  sigh,
  smile,
  wince,
  yawn,
} from "../src/index.ts"

test.each([
  breathing(),
  blink(),
  sigh(),
  smile(),
  yawn(),
  wince(),
  relief(),
  brighten(),
])(
  "$name writes only face profile channels, with the profile's metadata",
  ({ channels }) => {
    for (const [channel, meta] of Object.entries(channels)) {
      expect(meta).toEqual(
        faceProfile.channels[channel as keyof typeof faceProfile.channels]
      )
    }
  }
)
