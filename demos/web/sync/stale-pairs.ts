export interface Pair {
  readonly contextTime: number
  readonly performanceTime: number
}

/** Provisional: the stale-pair measurement page's. */
const toleranceMs = 5

/**
 * Host ms less audio ms. It holds while the context runs, and a resume after
 * a suspend makes it larger by the time the audio clock stood still.
 */
const offsetOf = ({ contextTime, performanceTime }: Pair) =>
  performanceTime - contextTime * 1000

/**
 * The pairs read after one resume, against the offset they settle on, their
 * last one's. A read with no pair yet is neither stale nor fresh.
 * `firstFresh` is -1 when none is.
 */
export function roundOf(pairs: readonly Pair[]): {
  readonly stale: number
  readonly firstFresh: number
  readonly firstOffMs: number
} {
  const steady = offsetOf(pairs.at(-1)!)
  const read = pairs.filter(({ performanceTime }) => performanceTime > 0)
  const fresh = (pair: Pair) =>
    pair.performanceTime > 0 && Math.abs(offsetOf(pair) - steady) < toleranceMs
  return {
    stale: read.filter((pair) => !fresh(pair)).length,
    firstFresh: pairs.findIndex(fresh),
    firstOffMs: read.length > 0 ? offsetOf(read[0]!) - steady : 0,
  }
}

/** Provisional: the stale-pair measurement page's. */
const rounds = 5
/** Provisional: the stale-pair measurement page's. */
const suspendedMs = 1000
/** Display frames read after each resume. Provisional: the stale-pair measurement page's. */
const reads = 30
/** Keeps the output busy, and nearly silent. Provisional: the stale-pair measurement page's. */
const toneGain = 0.005

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const nextFrame = () => new Promise(requestAnimationFrame)

/**
 * Measures whether the first timestamp pairs after a resume are stale: on a
 * context of its own, it plays a quiet tone, then suspends the context for
 * 1 s and resumes it, 5 times, reading the pair on each of the 30 display
 * frames after each resume. `report` gets each line as it is known.
 */
export async function measureStalePairs(
  report: (line: string) => void
): Promise<void> {
  const context = new AudioContext()
  const tone = context.createOscillator()
  const gain = context.createGain()
  gain.gain.value = toneGain
  tone.connect(gain).connect(context.destination)
  tone.start()
  await context.resume()
  report(navigator.userAgent)
  report(
    `baseLatency ${context.baseLatency} s, outputLatency ${context.outputLatency} s`
  )
  let staleRounds = 0
  for (let round = 1; round <= rounds; round++) {
    await context.suspend()
    await wait(suspendedMs)
    await context.resume()
    const pairs: Pair[] = []
    for (let read = 0; read < reads; read++) {
      const { contextTime = 0, performanceTime = 0 } =
        context.getOutputTimestamp()
      pairs.push({ contextTime, performanceTime })
      await nextFrame()
    }
    const { stale, firstFresh, firstOffMs } = roundOf(pairs)
    if (stale > 0) staleRounds++
    report(
      `Round ${round}: ${stale} stale of ${reads} reads, the first fresh at read ${firstFresh}, the first off by ${firstOffMs.toFixed(1)} ms.`
    )
  }
  report(`Stale pairs after a resume in ${staleRounds} of ${rounds} rounds.`)
  tone.stop()
  await context.close()
}
