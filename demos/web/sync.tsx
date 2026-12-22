import "./page.css"
import { faceProfile } from "@openpet/contract"
import { createPlayhead } from "@openpet/playhead"
import { createWebAudioRenderer } from "@openpet/renderer-web-audio"
import { Button } from "@ui-sdk/react/button"
import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { SoundToggle, useSound } from "./sound-toggle.tsx"
import { clickVoice, createBeats, flashOf } from "./sync/beat.ts"
import { measureStalePairs } from "./sync/stale-pairs.ts"

const asMs = (seconds?: number) =>
  seconds === undefined ? "not reported" : `${(seconds * 1000).toFixed(1)} ms`

function Sync() {
  const { sound, on: soundOn, turn: turnSound } = useSound()
  const [latencies, setLatencies] = useState<readonly string[]>()
  const [failure, setFailure] = useState<string>()
  const [measuring, setMeasuring] = useState(false)
  const [measured, setMeasured] = useState<readonly string[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext("2d")!
    const playhead = createPlayhead({
      channels: faceProfile.channels,
      draw(values) {
        context.fillStyle = flashOf(values)
        context.fillRect(0, 0, element.width, element.height)
      },
    })
    const beats = createBeats([
      playhead,
      createWebAudioRenderer({ output: sound.output, voice: clickVoice }),
    ])
    let pending = 0
    function frame() {
      pending = requestAnimationFrame(frame)
      try {
        beats.advance(performance.now())
      } catch (error) {
        cancelAnimationFrame(pending)
        setFailure(String(error))
      }
    }
    frame()
    return () => {
      cancelAnimationFrame(pending)
      playhead.stop()
    }
  }, [sound])

  useEffect(() => {
    if (!soundOn) return
    const read = () => {
      const { baseLatency, outputLatency, getOutputTimestamp } = sound.output
      const { performanceTime = 0 } = getOutputTimestamp?.() ?? {}
      setLatencies([
        `Base latency: ${asMs(baseLatency)}`,
        `Output latency: ${asMs(outputLatency)}`,
        `Timestamp pairs: ${performanceTime > 0 ? "available" : "none yet"}`,
      ])
    }
    read()
    const interval = setInterval(read, 500)
    return () => clearInterval(interval)
  }, [sound, soundOn])

  function measure() {
    setMeasuring(true)
    setMeasured([])
    void measureStalePairs((line) => setMeasured((lines) => [...lines, line]))
      .catch((error: unknown) =>
        setMeasured((lines) => [...lines, `Failed: ${String(error)}`])
      )
      .finally(() => setMeasuring(false))
  }

  return (
    <>
      <header>
        <h1>openpet: sync</h1>
        <SoundToggle on={soundOn} onSound={turnSound} />
      </header>
      <main>
        <canvas
          ref={canvas}
          className="flash"
          aria-label="A white flash once a second"
        />
        <section className="notes">
          <h2>The output</h2>
          {(latencies ?? ["Turn sound on to read the output's latencies."]).map(
            (line) => (
              <p key={line}>{line}</p>
            )
          )}
          <h2>Film it</h2>
          <p>
            Once a second the canvas flashes white and the speaker clicks, at
            the same presentation time. Turn sound on, then film the screen and
            the speaker together at 240 fps. Count the frames between the first
            white frame and the start of the click, and multiply by 4.17 ms. The
            canvas is white while its playhead is within half a tick of the
            beat, so its first white frame can come up to 8 ms early: average
            several beats. If the flash comes after the click, that difference
            is the canvas latency.
          </p>
          <h2>Measure the stale pair</h2>
          <p>
            Plays a quiet tone, then suspends the audio for 1 s and resumes it,
            5 times, and reports how many timestamp pairs after each resume
            still carry the time from before it.
          </p>
          <Button className="action" disabled={measuring} onClick={measure}>
            Measure
          </Button>
          <pre>{measured.join("\n")}</pre>
        </section>
      </main>
      <footer>
        <p>
          No runtime and no creature: the page makes each tick's frame itself.{" "}
          <a href="./">Back to the creature</a>.
          {failure && ` The beat failed: ${failure}`}
        </p>
      </footer>
    </>
  )
}

createRoot(document.getElementById("root")!).render(<Sync />)
