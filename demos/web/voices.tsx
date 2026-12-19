import "./voices/style.css"
import { drawFace } from "@openpet/renderer-canvas"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import type { Fixture } from "../../tests/replay/inputs.ts"
import feelTags from "../../tests/replay/sessions/feel-tags.json"
import { fitToDevicePixels } from "./fit.ts"
import { scenarios } from "./listen/scenarios.ts"
import { pinSliders, type Pins } from "./listen/tuning.ts"
import { startRun } from "./run.ts"
import { sketchAudio, type Settings } from "./voices/audio.ts"
import { synthesize, voices, type Knobs } from "./voices/synth.ts"

const loops: Record<string, Fixture> = {
  ...scenarios,
  "feel-tags": feelTags as unknown as Fixture,
}
const seed = 7

function waveform(voice: Settings["voice"]) {
  const samples = new Float32Array(3200)
  synthesize(
    samples,
    16000,
    voice,
    voice.knobs,
    { role: "emphasized", pitchStep: 2, lengthMs: 200 },
    { energy: 0, pleasantness: 0 }
  )
  const peaks = Array.from({ length: 40 }, (_, i) =>
    Math.max(...samples.subarray(i * 80, (i + 1) * 80).map(Math.abs))
  )
  const scale = 14 / Math.max(...peaks)
  return peaks
    .map((peak, i) => {
      const height = Math.round(peak * scale)
      return `M${2 + i * 3} ${16 - height}v${2 * height}`
    })
    .join(" ")
}

const cards = voices.map((voice) => ({ voice, wave: waveform(voice) }))

function Slider({
  label,
  value,
  range = { min: 0, max: 1, step: 0.01 },
  onChange,
}: {
  label: string
  value?: number
  range?: { min: number; max: number; step: number }
  onChange: (value: number) => void
}) {
  const { min, max, step } = range
  return (
    <label className="slider">
      <span>{label}</span>
      <output>{value?.toFixed(2) ?? "Auto"}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value ?? 0}
        aria-label={label}
        aria-valuetext={value === undefined ? "Follow creature" : undefined}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  )
}

function CopySettings({ text }: { text: string }) {
  const [status, setStatus] = useState<"ready" | "copied" | "manual">("ready")
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus("copied")
    } catch {
      setStatus("manual")
    }
  }
  useEffect(() => {
    if (status !== "copied") return
    const timer = setTimeout(() => setStatus("ready"), 1800)
    return () => clearTimeout(timer)
  }, [status])
  return (
    <>
      <button className="copy" onClick={copy} aria-live="polite">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <rect x="7" y="7" width="10" height="11" rx="2" />
          <path d="M4 13H3a1 1 0 0 1-1-1V4a2 2 0 0 1 2-2h8a1 1 0 0 1 1 1v1" />
        </svg>
        {status === "copied" ? "Copied" : "Copy settings"}
      </button>
      {status === "manual" && (
        <label className="manual">
          Select and copy these settings
          <textarea
            readOnly
            value={text}
            onFocus={(event) => event.target.select()}
          />
        </label>
      )}
    </>
  )
}

function Sketchbook() {
  const [voice, setVoice] = useState(voices[0]!)
  const [scenario, setScenario] = useState("working")
  const [settings, setSettings] = useState<Record<string, Knobs>>({})
  const [pins, setPins] = useState<Pins>({})
  const [playing, setPlaying] = useState(false)
  const [repeat, setRepeat] = useState(0)
  const [failure, setFailure] = useState("")
  const [line, setLine] = useState("")
  const canvas = useRef<HTMLCanvasElement>(null)
  const progress = useRef<HTMLProgressElement>(null)
  const context = useRef<AudioContext>(undefined)
  const knobs = settings[voice.name] ?? voice.knobs
  const tuning = useEffectEvent(() => ({ voice, knobs, pins }))
  const fixture = loops[scenario]!
  const text = JSON.stringify(
    { voice: voice.name, knobs, pins, scenario, seed },
    null,
    2
  )

  function restart() {
    setRepeat((n) => n + 1)
  }

  function pick(candidate: Settings["voice"]) {
    setVoice(candidate)
    if (playing) restart()
  }

  useEffect(() => fitToDevicePixels(canvas.current!), [])
  useEffect(() => {
    const face = canvas.current!.getContext("2d")!
    const bar = progress.current!
    const audio = playing ? sketchAudio(context.current!, tuning) : undefined
    bar.value = 0
    setLine("")
    const run = startRun({
      seed,
      shown: "canvas",
      draws: { canvas: (values) => drawFace(face, values) },
      audio: audio ?? { render() {} },
      onViewError: (_, error) => setFailure(String(error)),
      onAudioError: (error) => setFailure(String(error)),
      replay: playing
        ? {
            fixture,
            watch({ elapsedMs, stream }) {
              for (let i = stream.length - 1; i >= 0; i--) {
                const entry = stream[i]!
                if (entry.kind === "text") {
                  setLine(entry.text)
                  break
                }
              }
              bar.value = elapsedMs / 1000
              if (elapsedMs >= fixture.seconds * 1000) restart()
            },
          }
        : undefined,
    })
    return () => {
      run.stop()
      audio?.stop()
    }
  }, [playing, fixture, repeat])

  async function toggle() {
    setFailure("")
    if (playing) return setPlaying(false)
    try {
      context.current ??= new AudioContext()
      await context.current.resume()
      setPlaying(true)
    } catch (error) {
      setFailure(String(error))
    }
  }

  return (
    <main>
      <header>
        <div className="brand">
          <svg viewBox="0 0 28 24" aria-hidden="true">
            <path d="M2 10v4m6-9v14m6-17v20m6-15v10m6-7v4" />
          </svg>
          openpet
        </div>
        <h1>Voice sketchbook</h1>
        <a href="./listen.html">Reference voice ↗</a>
      </header>
      <div className="studio">
        <section className="stage" aria-label="Playback">
          <div className="transport">
            <button className="play" onClick={toggle}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                {playing ? (
                  <rect x="2" y="2" width="12" height="12" rx="2" />
                ) : (
                  <path d="M3 1L15 8 3 15Z" />
                )}
              </svg>
              {playing ? "Stop" : "Play loop"}
            </button>
            <button
              title="Restart"
              aria-label="Restart"
              onClick={restart}
              disabled={!playing}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 3v5h5M3 8a7 7 0 1 1 .8 6" />
              </svg>
            </button>
            <select
              aria-label="Scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
            >
              {Object.keys(loops).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <canvas aria-label="The creature" ref={canvas} />
          <p className="line">
            {playing ? line || "…" : "Press play to hear the opening phrase."}
          </p>
          <progress
            ref={progress}
            max={fixture.seconds}
            aria-label="Loop progress"
          />
        </section>
        <section className="tuning">
          <div className="current">
            <h2 style={{ color: voice.color }}>{voice.name}</h2>
            <select
              aria-label="Voice"
              value={voice.name}
              style={{ color: voice.color }}
              onChange={(e) => pick(voices[e.target.selectedIndex]!)}
            >
              {voices.map((candidate) => (
                <option key={candidate.name}>{candidate.name}</option>
              ))}
            </select>
            <span>{voice.technique}</span>
            <CopySettings key={text} text={text} />
          </div>
          <div className="controls">
            <section>
              <div className="heading">
                <h3>Voice</h3>
                <button
                  onClick={() =>
                    setSettings({ ...settings, [voice.name]: voice.knobs })
                  }
                >
                  Reset
                </button>
              </div>
              {Object.entries(knobs).map(([label, value]) => (
                <Slider
                  key={label}
                  label={label}
                  value={value}
                  onChange={(n) =>
                    setSettings({
                      ...settings,
                      [voice.name]: { ...knobs, [label]: n },
                    })
                  }
                />
              ))}
            </section>
            <section>
              <div className="heading">
                <h3>Feeling</h3>
                <button onClick={() => setPins({})}>Follow creature</button>
              </div>
              {(Object.keys(pinSliders) as (keyof Pins)[]).map((key) => (
                <Slider
                  key={key}
                  label={pinSliders[key].label}
                  value={pins[key]}
                  range={pinSliders[key]}
                  onChange={(n) => setPins({ ...pins, [key]: n })}
                />
              ))}
              <p className="hint">
                Sliders affect the sound alone. Auto follows the creature.
              </p>
            </section>
          </div>
        </section>
      </div>
      {failure && <p role="alert">{failure}</p>}
      <div className="legend">
        <h2>Voices</h2>
        <span>Pick a voice to replay the same opening.</span>
      </div>
      <div className="bank">
        {cards.map(({ voice: candidate, wave }) => (
          <button
            key={candidate.name}
            aria-pressed={candidate === voice}
            style={{ color: candidate.color }}
            onClick={() => pick(candidate)}
          >
            <span className="identity">
              <strong>{candidate.name}</strong>
              <svg aria-hidden="true" viewBox="0 0 120 32">
                <path d={wave} />
              </svg>
              <span className="radio" />
            </span>
            <span className="technique">{candidate.technique}</span>
            <span className="personality">{candidate.personality}</span>
            <span className="feeling">{candidate.feeling}</span>
          </button>
        ))}
      </div>
    </main>
  )
}

createRoot(document.getElementById("root")!).render(<Sketchbook />)
