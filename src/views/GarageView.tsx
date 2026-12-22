import { useState } from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import { CarModel } from "../three/CarModel"
import { SceneStage } from "../three/SceneStage"
import { PART_INFO, PART_ORDER, type PartId } from "../three/parts"
import type { Setup } from "../state/setup"

/**
 * Garage — Phase 1: the original 3D car, clickable parts, plain-English text.
 *
 * Every mesh in `CarModel` is built from Three.js primitives, so there are no
 * downloaded models and no real team's car being copied. Each part carries a
 * `PartId`; clicking it (or a chip below) lights that part up and prints its
 * explanation. The setup sliders already bend the real geometry: wing angles
 * rotate the wings, suspension stiffness thickens the springs, the compound
 * repaints the tyre sidewalls.
 */
export function GarageView({ setup }: { setup: Setup }) {
  const [selected, setSelected] = useState<PartId | null>("frontWing")
  const info = selected ? PART_INFO[selected] : null

  return (
    <>
      <Canvas shadows dpr={[1, 2]} camera={{ position: [5.4, 2.5, 6.2], fov: 40 }} gl={{ antialias: true }}>
        <SceneStage gridFade={34} />
        <CarModel setup={setup} selected={selected} onPick={setSelected} />
        <OrbitControls
          makeDefault
          target={[0, 0.55, 0]}
          minDistance={2.4}
          maxDistance={18}
          maxPolarAngle={Math.PI / 2 - 0.04}
          enableDamping
          dampingFactor={0.08}
        />
      </Canvas>

      <div className="inspector">
        <div className="inspector-head">
          <span className="inspector-title">{info ? info.name : "Click a part on the car"}</span>
          <span className="inspector-hint">drag to orbit &middot; scroll to zoom</span>
        </div>

        {info ? (
          <>
            <p className="inspector-what">{info.what}</p>
            <p className="inspector-sim">
              <span className="inspector-sim-label">Change it in the panel</span>
              {info.sim}
            </p>
          </>
        ) : (
          <p className="inspector-what">
            Every part here is drawn from primitives — boxes, cylinders, cones and a torus. Pick a part to see what it
            does on a real car and which control moves it in this simulator.
          </p>
        )}

        <div className="part-list" role="group" aria-label="Car parts">
          {PART_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className="part-chip"
              aria-pressed={selected === id}
              onClick={() => setSelected(id)}
            >
              {PART_INFO[id].name}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
