import { useState, useEffect } from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import { CarModel } from "../three/CarModel"
import { SceneStage } from "../three/SceneStage"
import { PART_INFO, PART_ORDER, type PartId } from "../three/parts"
import type { Setup } from "../state/setup"
import { DEFAULT_SETUP } from "../state/setup"

/**
 * Showcase — a dedicated full-screen page to display the F1 car.
 *
 * Clean, immersive 3D view with auto-rotation, part highlighting,
 * and a spec sheet. No setup panel, no telemetry — just the car.
 */
export function ShowcaseView() {
  const [selected, setSelected] = useState<PartId | null>("frontWing")
  const [autoRotate, setAutoRotate] = useState(true)
  const [showSpecs, setShowSpecs] = useState(false)
  const [showParts, setShowParts] = useState(true)
  const [animateIn, setAnimateIn] = useState(false)

  // Trigger entrance animation
  useEffect(() => {
    const t = setTimeout(() => setAnimateIn(true), 50)
    return () => clearTimeout(t)
  }, [])

  const info = selected ? PART_INFO[selected] : null

  // A show-car setup: balanced, medium compound, dry track
  const showcaseSetup: Setup = {
    ...DEFAULT_SETUP,
    frontWing: 14,
    rearWing: 22,
    suspension: 6,
    brakeBalance: 54,
    tirePressure: 22.5,
    compound: "medium",
    wetness: 0,
  }

  return (
    <div className="showcase">
      {/* WebGL Canvas — full viewport */}
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [6, 2.2, 6.5], fov: 35 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x121417, 1)
        }}
      >
        <SceneStage grid={false} fog={false} shadowSpan={12} lightHeight={10} />
        <CarModel setup={showcaseSetup} selected={selected} onPick={setSelected} />
        <OrbitControls
          makeDefault
          target={[0, 0.55, 0]}
          minDistance={2.2}
          maxDistance={22}
          maxPolarAngle={Math.PI / 2 - 0.04}
          enableDamping
          dampingFactor={0.06}
          autoRotate={autoRotate}
          autoRotateSpeed={0.4}
        />
      </Canvas>

      {/* Hero badge — entrance animated */}
      <div className={`showcase-badge ${animateIn ? "visible" : ""}`}>
        <span className="badge-label">F1Lab</span>
        <span className="badge-sub">Procedural F1 Car — Built from Primitives</span>
      </div>

      {/* Part chips — bottom center */}
      {showParts && (
        <div className={`showcase-parts ${animateIn ? "visible" : ""}`} role="group" aria-label="Car parts">
          {PART_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`part-chip ${selected === id ? "active" : ""}`}
              aria-pressed={selected === id}
              onClick={() => setSelected(id)}
              title={PART_INFO[id].what}
            >
              {PART_INFO[id].name}
            </button>
          ))}
        </div>
      )}

      {/* Info panel — left side, appears on part select */}
      {info && (
        <div className={`showcase-info ${animateIn ? "visible" : ""}`}>
          <h2>{info.name}</h2>
          <p className="info-what">{info.what}</p>
          <p className="info-sim"><strong>In the sim:</strong> {info.sim}</p>
        </div>
      )}

      {/* Controls — top right */}
      <div className={`showcase-controls ${animateIn ? "visible" : ""}`}>
        <button
          className="control-btn"
          onClick={() => setAutoRotate(!autoRotate)}
          aria-pressed={autoRotate}
          title={autoRotate ? "Pause rotation" : "Resume auto-rotation"}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {autoRotate ? (
              <>
                <path d="M19 12H5" />
                <path d="M12 19V5" />
              </>
            ) : (
              <>
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6l4 2" />
              </>
            )}
          </svg>
          <span>{autoRotate ? "Auto-Rotate" : "Paused"}</span>
        </button>

        <button
          className="control-btn"
          onClick={() => setShowParts(!showParts)}
          aria-pressed={showParts}
          title={showParts ? "Hide part list" : "Show part list"}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>{showParts ? "Parts" : "Parts"}</span>
        </button>

        <button
          className="control-btn specs-toggle"
          onClick={() => setShowSpecs(!showSpecs)}
          aria-pressed={showSpecs}
          title={showSpecs ? "Hide specifications" : "Show specifications"}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="3" width="20" height="14" rx="2" />
            <path d="M8 21h8" />
            <path d="M12 17v4" />
          </svg>
          <span>Specs</span>
        </button>
      </div>

      {/* Specifications panel — right side, toggleable */}
      {showSpecs && (
        <div className={`showcase-specs ${animateIn ? "visible" : ""}`}>
          <h3>Vehicle Specifications</h3>
          <dl className="specs-grid">
            <dt>Chassis</dt>
            <dd>Carbon-fibre monocoque (procedural)</dd>

            <dt>Length × Width × Height</dt>
            <dd>5.6 m × 2.0 m × 0.95 m</dd>

            <dt>Wheelbase</dt>
            <dd>3.7 m</dd>

            <dt>Front Track / Rear Track</dt>
            <dd>1.72 m / 1.84 m</dd>

            <dt>Front Tyres</dt>
            <dd>340 mm diameter × 360 mm wide</dd>

            <dt>Rear Tyres</dt>
            <dd>350 mm diameter × 400 mm wide</dd>

            <dt>Minimum Weight (dry)</dt>
            <dd>798 kg (car + driver, no fuel)</dd>

            <dt>Power Unit</dt>
            <dd>1.6 L V6 turbo-hybrid, ~630 kW</dd>

            <dt>Gearbox</dt>
            <dd>8-speed sequential, semi-automatic</dd>

            <dt>Front Wing</dt>
            <dd>Multi-element, adjustable flap (0–30°)</dd>

            <dt>Rear Wing</dt>
            <dd>Two-element main plane + DRS (0–45°)</dd>

            <dt>Floor</dt>
            <dd>Venturi tunnels with upswept diffuser</dd>

            <dt>Suspension</dt>
            <dd>Double wishbone, pushrod, torsion springs</dd>

            <dt>Brakes</dt>
            <dd>Carbon-carbon discs, 6-piston calipers</dd>

            <dt>DRS</dt>
            <dd>Rear wing flap, driver-activated</dd>

            <dt>ERS</dt>
            <dd>MGU-K (kinetic) + MGU-H (heat)</dd>
          </dl>
        </div>
      )}

      {/* Footer attribution */}
      <div className="showcase-footer">
        <p>
          Every surface is generated from Three.js primitives — no external models, no scanned data.
          <br />
          Physics: custom aero, tyre &amp; fuel model • Rendering: React Three Fiber + drei
        </p>
      </div>
    </div>
  )
}