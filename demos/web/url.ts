import type { RendererKind } from "./fallback.ts"

export interface Session {
  /** A replay fixture's name. Live when left out. */
  readonly scenario?: string
  readonly seed: number
}

/** The seed a replay's snapshot and plot use. */
const replaySeed = 7

export const isSeed = (value: number) =>
  Number.isInteger(value) && value >= -(2 ** 31) && value < 2 ** 31

export function parseSession(
  search: string,
  fixtures: readonly string[],
  randomSeed: () => number
): { readonly session: Session; readonly unknownReplay?: string } {
  const params = new URLSearchParams(search)
  const replay = params.get("replay")
  const scenario =
    replay !== null && fixtures.includes(replay) ? replay : undefined
  const requested = params.get("seed")
  const seed =
    requested !== null && /^-?\d+$/.test(requested) && isSeed(Number(requested))
      ? Number(requested)
      : scenario === undefined
        ? randomSeed()
        : replaySeed
  const session = scenario === undefined ? { seed } : { scenario, seed }
  return replay !== null && scenario === undefined
    ? { session, unknownReplay: replay }
    : { session }
}

/** The shader unless the address asks for the canvas. */
export const parseRenderer = (search: string): RendererKind =>
  new URLSearchParams(search).get("renderer") === "canvas" ? "canvas" : "shader"

export function formatSession(
  { scenario, seed }: Session,
  renderer: RendererKind = "shader"
): string {
  const params = new URLSearchParams({ seed: String(seed) })
  if (scenario !== undefined) params.set("replay", scenario)
  if (renderer !== "shader") params.set("renderer", renderer)
  return `?${params}`
}
