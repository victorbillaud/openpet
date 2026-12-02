import { faceProfile } from "@openpet/core"
import { expect, test } from "vitest"
import { blink, breathing, sigh, yawn } from "../src/index.ts"

test.each([breathing(), blink(), sigh(), yawn()])(
  "$name writes only face profile channels, with the profile's metadata",
  ({ channels }) => {
    for (const [channel, meta] of Object.entries(channels)) {
      expect(meta).toEqual(
        faceProfile.channels[channel as keyof typeof faceProfile.channels]
      )
    }
  }
)
