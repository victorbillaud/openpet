import "./page.css"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { createRoot } from "react-dom/client"
import type { Fixture } from "../../tests/replay/inputs.ts"
import { creature } from "../creature.ts"
import { shownRenderer, unavailableReason } from "./fallback.ts"
import { marksOf, passedCount, playheadAt, type Mark } from "./marks.ts"
import type { StreamEntry } from "./play.ts"
import { startGpu, startRun } from "./run.ts"
import { Stream } from "./stream.tsx"
import { InputTimeline } from "./timeline.tsx"
import { SessionToolbar } from "./toolbar.tsx"
import {
  formatSession,
  parseRenderer,
  parseSession,
  type Session,
} from "./url.ts"

declare const FIXTURES: readonly string[]

const loadFixture = (name: string): Promise<Fixture> =>
  import(`../../tests/replay/sessions/${name}.json`).then(
    (module: { default: Fixture }) => module.default
  )

function App() {
  const [{ session, unknownReplay }, setPage] = useState(() =>
    parseSession(location.search, FIXTURES, () => (Math.random() * 2 ** 32) | 0)
  )
  const [restarts, setRestarts] = useState(0)
  const [timeline, setTimeline] = useState<{
    readonly marks: readonly Mark[]
    readonly durationMs: number
  }>()
  const [stream, setStream] = useState<readonly StreamEntry[]>([])
  const [passed, setPassed] = useState(0)
  const [clock, setClock] = useState("")
  const [failure, setFailure] = useState<string>()
  const [asked, setAsked] = useState(() => parseRenderer(location.search))
  const [unavailable, setUnavailable] = useState<string>()
  const shown = shownRenderer(asked, unavailable)
  const canvas = useRef<HTMLCanvasElement>(null)
  const shaderCanvas = useRef<HTMLCanvasElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const gpu = useRef<ReturnType<typeof startGpu>>(undefined)
  const run = useRef<ReturnType<typeof startRun>>(undefined)
  const shownNow = useRef(shown)

  const changeSession = useCallback(
    (next: Session) => setPage({ session: next }),
    []
  )
  const restart = useCallback(() => setRestarts((count) => count + 1), [])

  useEffect(() => {
    history.replaceState(null, "", formatSession(session, asked))
  }, [session, asked])

  // Before paint, or the shader canvas would show the picture it drew last.
  useLayoutEffect(() => {
    shownNow.current = shown
    run.current?.show(shown)
  }, [shown])

  useEffect(() => fitToDevicePixels(canvas.current!), [])

  useEffect(() => {
    let current: ReturnType<typeof startRun> | undefined
    let stopped = false
    setStream([])
    setFailure(undefined)
    const loading =
      session.scenario === undefined
        ? Promise.resolve(undefined)
        : loadFixture(session.scenario)
    gpu.current ??= startGpu(shaderCanvas.current!)
    void Promise.all([loading, gpu.current]).then(([fixture, started]) => {
      if (stopped) return
      if ("failure" in started)
        setUnavailable(unavailableReason(started.failure))
      const marks = fixture ? marksOf(creature, fixture) : []
      const durationMs = (fixture?.seconds ?? 0) * 1000
      setTimeline(fixture && { marks, durationMs })
      current = startRun({
        canvas: canvas.current!,
        shader: "gpu" in started ? started : undefined,
        seed: session.seed,
        onRendererError(kind, error) {
          if (kind === "canvas") return setFailure(String(error))
          const failure = { stage: "run", error } as const
          gpu.current = Promise.resolve({ failure })
          setUnavailable(unavailableReason(failure))
        },
        replay: fixture && {
          fixture,
          // A state set to the value it holds renders nothing, so React works
          // only on the display frames that change what the page shows. The
          // playhead moves on every one, so it moves without React.
          watch(playback) {
            const { fraction, clock } = playheadAt(
              playback.elapsedMs,
              durationMs
            )
            setStream(playback.stream)
            setPassed(passedCount(marks, playback.elapsedMs))
            setClock(clock)
            playhead.current?.style.setProperty("--at", String(fraction))
          },
        },
      })
      current.show(shownNow.current)
      run.current = current
    })
    return () => {
      stopped = true
      current?.stop()
      run.current = undefined
    }
  }, [session, restarts])

  return (
    <>
      <header>
        <h1>openpet</h1>
        <SessionToolbar
          session={session}
          fixtures={FIXTURES}
          onSession={changeSession}
          onRestart={restart}
          shown={shown}
          shaderUnavailable={unavailable !== undefined}
          onRenderer={setAsked}
        />
      </header>
      <main>
        <div className="creature">
          <canvas
            ref={shaderCanvas}
            aria-label="The creature"
            hidden={shown !== "shader"}
          />
          <canvas
            ref={canvas}
            aria-label="The creature"
            hidden={shown !== "canvas"}
          />
        </div>
        <Stream live={session.scenario === undefined} stream={stream} />
      </main>
      {timeline && (
        <InputTimeline
          marks={timeline.marks}
          durationMs={timeline.durationMs}
          passed={passed}
          clock={clock}
          playhead={playhead}
        />
      )}
      <footer>
        <p>
          {statusOf(session, unknownReplay)}
          {failure && ` The canvas failed and was detached: ${failure}`}
        </p>
        {asked === "shader" && unavailable !== undefined && (
          <p>Drawn with the canvas renderer: {unavailable}.</p>
        )}
      </footer>
    </>
  )
}

function statusOf({ scenario, seed }: Session, unknownReplay?: string) {
  if (unknownReplay !== undefined) {
    return `No replay fixture named ${unknownReplay}. Seed ${seed}.`
  }
  if (scenario === undefined) {
    return `Seed ${seed}. Replay it in a terminal with pnpm demo --seed ${seed}.`
  }
  return `Replaying ${scenario} at seed ${seed}, in real time. Inputs land on display frames, so ticks can differ from the snapshot.`
}

/**
 * Keeps the canvas's buffer at its box in device pixels. Setting the size
 * clears the canvas after the renderer drew this display frame, so the picture
 * is put back until the renderer draws the next one, scaled the way the face
 * is drawn: to the shorter side, centred.
 */
function fitToDevicePixels(element: HTMLCanvasElement): () => void {
  function fit(width: number, height: number) {
    // A hidden canvas has no box. It keeps its picture for when it's shown.
    if (width === 0 || height === 0) return
    if (element.width === width && element.height === height) return
    const picture = element.cloneNode() as HTMLCanvasElement
    const scale =
      Math.min(width, height) / Math.min(picture.width, picture.height)
    const drawn = scale > 0 && Number.isFinite(scale)
    if (drawn) picture.getContext("2d")!.drawImage(element, 0, 0)
    element.width = width
    element.height = height
    if (!drawn) return
    const scaledWidth = picture.width * scale
    const scaledHeight = picture.height * scale
    element
      .getContext("2d")!
      .drawImage(
        picture,
        (width - scaledWidth) / 2,
        (height - scaledHeight) / 2,
        scaledWidth,
        scaledHeight
      )
  }
  const box = element.getBoundingClientRect()
  fit(
    Math.round(box.width * devicePixelRatio),
    Math.round(box.height * devicePixelRatio)
  )
  const observer = new ResizeObserver(([entry]) => {
    const device = entry!.devicePixelContentBoxSize?.[0]
    const css = entry!.contentBoxSize[0]!
    fit(
      device?.inlineSize ?? Math.round(css.inlineSize * devicePixelRatio),
      device?.blockSize ?? Math.round(css.blockSize * devicePixelRatio)
    )
  })
  try {
    observer.observe(element, { box: "device-pixel-content-box" })
  } catch {
    // Safari has no device-pixel box, and throws on one it doesn't know.
    observer.observe(element)
  }
  return () => observer.disconnect()
}

createRoot(document.getElementById("root")!).render(<App />)
