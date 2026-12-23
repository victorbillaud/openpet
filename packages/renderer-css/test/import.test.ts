import { expect, test } from "vitest"

test("importing the package touches no page", async () => {
  const touched: string[] = []
  for (const name of [
    "document",
    "window",
    "requestAnimationFrame",
    "MutationObserver",
  ]) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get: () => void touched.push(name),
    })
  }
  const { createCssRenderer } = await import("../src/index.ts")
  expect(createCssRenderer).toBeTypeOf("function")
  expect(touched).toEqual([])
})
