import { describe, expect, test } from "vitest"
import { shownRenderer, unavailableReason } from "../../demos/web/fallback.ts"

describe("the web demo's renderer fallback", () => {
  test("shows the shader only when it's asked for and available", () => {
    expect(shownRenderer("shader", undefined)).toBe("shader")
    expect(shownRenderer("shader", "this browser has no WebGPU")).toBe("canvas")
    expect(shownRenderer("canvas", undefined)).toBe("canvas")
    expect(shownRenderer("canvas", "this browser has no WebGPU")).toBe("canvas")
  })

  test("says why the shader can't be shown", () => {
    expect(unavailableReason({ stage: "insecure" })).toBe(
      "WebGPU needs HTTPS or localhost"
    )
    expect(unavailableReason({ stage: "webgpu" })).toBe(
      "this browser has no WebGPU"
    )
    expect(unavailableReason({ stage: "adapter" })).toBe(
      "WebGPU found no graphics adapter"
    )
    expect(
      unavailableReason({ stage: "init", error: new Error("Out of memory.") })
    ).toBe("WebGPU didn't start (Out of memory)")
    expect(
      unavailableReason({
        stage: "compile",
        error: new Error("Unknown identifier.\nAt line 3."),
      })
    ).toBe("the shader didn't compile (Unknown identifier)")
    expect(unavailableReason({ stage: "run", error: "device lost" })).toBe(
      "the shader renderer failed (device lost)"
    )
  })
})
