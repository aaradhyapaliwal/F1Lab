import { useCallback, useMemo, useState } from "react"
import { DEFAULT_SETUP, type Setup } from "./state/setup"
import { useSimulation } from "./physics/useSimulation"
import { SetupPanel } from "./panels/SetupPanel"
import { TelemetryPanel } from "./panels/TelemetryPanel"
import { PlaybackBar } from "./panels/PlaybackBar.tsx"
import { TelemetryStrip } from "./charts/TelemetryStrip.tsx"
import { GarageView } from "./views/GarageView"
import { CircuitView } from "./views/CircuitView"
import { WindTunnelView } from "./views/WindTunnelView"
import { StrategyView } from "./views/StrategyView"
import { ShowcaseView } from "./views/ShowcaseView"
import "./app.css"

export type ViewKey = "garage" | "circuit" | "tunnel" | "strategy" | "showcase"

const VIEWS: { key: ViewKey; label: string }[] = [
  { key: "garage", label: "Garage" },
  { key: "circuit", label: "Circuit" },
  { key: "tunnel", label: "Wind Tunnel" },
  { key: "strategy", label: "Strategy" },
  { key: "showcase", label: "Showcase" },
]

/** Steps for the guided demo tour. */
const DEMO_STEPS: {
  view: ViewKey
  title: string
  body: string
  action?: () => void
}[] = [
  {
    view: "showcase",
    title: "Showcase — The Car",
    body:
      "A full-screen procedural F1 car built entirely from Three.js primitives. Auto-rotates, click parts to learn, toggle specs. No external models.",
  },
  {
    view: "garage",
    title: "Garage — 3D Car Explorer",
    body:
      "Click any part of the car to learn what it does. Wing angles, suspension, and tyre compound all update the live physics.",
  },
  {
    view: "circuit",
    title: "Circuit — Live Lap Telemetry",
    body:
      "Watch the car lap Apex Park Circuit. The charts below show speed, throttle/brake, and tyre temps at ~10 Hz. Use 1x/2x/4x to speed up playback.",
  },
  {
    view: "tunnel",
    title: "Wind Tunnel — Aero Visualisation",
    body:
      "Streamlines or smoke mode shows airflow over the car. Drag (red) and downforce (teal) arrows scale with wind speed. Readouts give Cl/Cd, aero balance, and theoretical vMax.",
  },
  {
    view: "strategy",
    title: "Strategy — Race Planner",
    body:
      "Three preset strategies plus a 1/2-stop optimizer. Stint breakdown, lap-by-lap gap chart, and finishing times all driven by the same physics model.",
  },
  {
    view: "garage",
    title: "Setup Panel — Your Controls",
    body:
      "Six sliders + tyre compound. Each has a plain-English explanation that updates live with physics outputs. The predicted lap time and delta vs baseline are at the top.",
  },
]

export default function App() {
  const [view, setView] = useState<ViewKey>("garage")
  const [setup, setSetup] = useState<Setup>(DEFAULT_SETUP)
  const [demoStep, setDemoStep] = useState<number | null>(null)
  const sim = useSimulation(setup)

  const patch = useCallback((part: Partial<Setup>) => {
    setSetup((prev) => ({ ...prev, ...part }))
  }, [])

  const reset = useCallback(() => setSetup(DEFAULT_SETUP), [])

  const startDemo = useCallback(() => {
    setDemoStep(0)
    setView("garage")
  }, [])

  const nextDemoStep = useCallback(() => {
    if (demoStep === null) return
    const next = demoStep + 1
    if (next >= DEMO_STEPS.length) {
      setDemoStep(null)
      return
    }
    setDemoStep(next)
    setView(DEMO_STEPS[next].view)
  }, [demoStep])

  const skipDemo = useCallback(() => {
    setDemoStep(null)
  }, [])

  /**
   * Setup-driven views are memoised: a slider move rebuilds them, a playback tick
   * does not. The Circuit view is deliberately outside the memo because the car
   * on it moves with the playback clock, so it is rebuilt ~10 times a second —
   * which is exactly what it is for.
   */
  const stage = useMemo(() => {
    switch (view) {
      case "garage":
        return <GarageView setup={setup} />
      case "tunnel":
        return <WindTunnelView setup={setup} />
      case "strategy":
        return <StrategyView setup={setup} />
      case "showcase":
        return <ShowcaseView />
      default:
        return null
    }
  }, [view, setup])

  const circuit = view === "circuit" ? <CircuitView frame={sim.frame} /> : null

  const currentStep = demoStep !== null ? DEMO_STEPS[demoStep] : null

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <b>
            F1<span>Lab</span>
          </b>
          <small>Race Engineering Simulator</small>
        </div>

        <nav className="tabs" role="tablist" aria-label="Views">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              className="tab"
              role="tab"
              aria-selected={view === v.key}
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <span className="sim-note">Simulated data</span>
          <button
            className="demo-btn"
            onClick={demoStep === null ? startDemo : nextDemoStep}
            disabled={demoStep !== null && demoStep === DEMO_STEPS.length - 1}
            title={demoStep === null ? "Start guided tour" : "Next step"}
          >
            {demoStep === null ? "Guided Demo" : `Step ${demoStep + 1} / ${DEMO_STEPS.length}`}
          </button>
          {demoStep !== null && (
            <button className="demo-btn" onClick={skipDemo} style={{ background: "transparent", borderColor: "var(--border)", color: "var(--muted)" }}>
              Skip
            </button>
          )}
        </div>
      </header>

      {demoStep !== null && currentStep && (
        <div className="demo-overlay" role="dialog" aria-modal="true" aria-labelledby="demo-title">
          <div className="demo-card">
            <h3 id="demo-title">{currentStep.title}</h3>
            <p>{currentStep.body}</p>
            <div className="demo-progress">
              {DEMO_STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`demo-dot ${i === demoStep ? "active" : ""} ${i < demoStep ? "done" : ""}`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="workspace">
        <aside className="panel">
          <SetupPanel setup={setup} onChange={patch} onReset={reset} lapTime={sim.lapTime} delta={sim.delta} result={sim.result} aero={sim.result?.aero} />
        </aside>

        <main className="center">
          <section className="stage">{view === "circuit" ? circuit : stage}</section>

          <PlaybackBar sim={sim} />

          <TelemetryStrip
            frames={sim.frames}
            current={sim.frame}
            result={sim.result}
            track={sim.track}
          />
        </main>

        <aside className="panel telemetry-panel">
          <TelemetryPanel frame={sim.frame} />
        </aside>
      </div>
    </div>
  )
}
