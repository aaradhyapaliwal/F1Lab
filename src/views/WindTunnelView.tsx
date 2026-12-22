import { useMemo, useState, useRef, useEffect } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { OrbitControls, Html, PerspectiveCamera } from "@react-three/drei"
import * as THREE from "three"
import { SceneStage } from "../three/SceneStage"
import { CarModel } from "../three/CarModel"
import { aeroOf, type AeroReadout } from "../physics/sim"
import type { Setup } from "../state/setup"

interface WindTunnelViewProps {
  setup: Setup
}

/** Wind tunnel: visualise the air flowing over the car at speed. */
export function WindTunnelView({ setup }: WindTunnelViewProps) {
  const [windKmh, setWindKmh] = useState(200)
  const [viewMode, setViewMode] = useState<"streamlines" | "smoke">("streamlines")
  const [cameraAngle, setCameraAngle] = useState<"side" | "top" | "rear" | "perspective">("perspective")
  const [showArrows, setShowArrows] = useState(true)
  const [particleCount, setParticleCount] = useState(1200)
  const [paused, setPaused] = useState(false)

  // Aero data from the physics model
  const aero = useMemo(() => aeroOf(setup), [setup])
  const dragNewtons = useMemo(() => 0.5 * 1.225 * aero.cd * 1.45 * (windKmh / 3.6) ** 2, [aero.cd, windKmh])
  const downforceKg = useMemo(() => (0.5 * 1.225 * aero.cl * 1.45 * (windKmh / 3.6) ** 2) / 9.81, [aero.cl, windKmh])

  // Camera positions for each angle
  const cameraPositions: Record<typeof cameraAngle, [number, number, number]> = {
    side: [0, 1.8, 7],
    top: [0, 12, 0.1],
    rear: [0, 1.8, -7],
    perspective: [5.4, 2.5, 6.2],
  }

  const cameraTargets: Record<typeof cameraAngle, [number, number, number]> = {
    side: [0, 0.55, 0],
    top: [0, 0, 0],
    rear: [0, 0.55, 0],
    perspective: [0, 0.55, 0],
  }

  return (
    <div className="wind-tunnel">
      {/* Controls overlay */}
      <div className="wt-controls">
        <div className="wt-control-group">
          <label>
            <span>Wind speed</span>
            <input
              type="range"
              min="50"
              max="350"
              step="10"
              value={windKmh}
              onChange={(e) => setWindKmh(Number(e.target.value))}
            />
            <output>{windKmh} km/h</output>
          </label>
        </div>

        <div className="wt-control-group">
          <label>
            <span>View mode</span>
            <select value={viewMode} onChange={(e) => setViewMode(e.target.value as typeof viewMode)}>
              <option value="streamlines">Streamlines</option>
              <option value="smoke">Smoke</option>
            </select>
          </label>
        </div>

        <div className="wt-control-group">
          <label>
            <span>Camera</span>
            <select value={cameraAngle} onChange={(e) => setCameraAngle(e.target.value as typeof cameraAngle)}>
              <option value="perspective">Perspective</option>
              <option value="side">Side</option>
              <option value="top">Top</option>
              <option value="rear">Rear</option>
            </select>
          </label>
        </div>

        <div className="wt-control-group">
          <label>
            <input type="checkbox" checked={showArrows} onChange={(e) => setShowArrows(e.target.checked)} />
            <span>Force arrows</span>
          </label>
          <label>
            <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} />
            <span>Pause flow</span>
          </label>
        </div>

        <div className="wt-control-group">
          <label>
            <span>Particles</span>
            <input
              type="range"
              min="400"
              max="3000"
              step="100"
              value={particleCount}
              onChange={(e) => setParticleCount(Number(e.target.value))}
            />
            <output>{particleCount}</output>
          </label>
        </div>
      </div>

      {/* 3D Scene */}
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: cameraPositions[cameraAngle], fov: cameraAngle === "top" ? 30 : 40 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ gl }) => { gl.setClearColor("#0d1013", 1) }}
      >
        <PerspectiveCamera
          makeDefault
          position={cameraPositions[cameraAngle]}
          fov={cameraAngle === "top" ? 30 : 40}
        />
        <SceneStage
          grid={cameraAngle !== "top"}
          gridFade={cameraAngle === "top" ? 60 : 30}
          fog={cameraAngle === "top" ? false : [20, 50]}
          shadowSpan={12}
          lightHeight={10}
        />

        {/* The car */}
        <CarModel setup={setup} />

        {/* Wind tunnel test section walls */}
        <TestSection />

        {/* Airflow particles */}
        <AirflowField
          windKmh={windKmh}
          mode={viewMode}
          particleCount={particleCount}
          paused={paused}
          setup={setup}
        />

        {/* Force arrows */}
        {showArrows && <ForceArrows aero={aero} windKmh={windKmh} />}

        <OrbitControls
          makeDefault
          target={cameraTargets[cameraAngle]}
          minDistance={cameraAngle === "top" ? 4 : 3}
          maxDistance={cameraAngle === "top" ? 40 : 25}
          maxPolarAngle={cameraAngle === "top" ? Math.PI / 2 - 0.01 : Math.PI / 2 - 0.04}
          enableDamping
          dampingFactor={0.08}
          enablePan={cameraAngle === "top"}
        />
      </Canvas>

      {/* Live readouts */}
      <div className="wt-readouts">
        <div className="wt-readout">
          <span className="wt-label">Downforce</span>
          <span className="wt-value">{Math.round(downforceKg)} kg</span>
          <span className="wt-sub">at {windKmh} km/h</span>
        </div>
        <div className="wt-readout">
          <span className="wt-label">Drag</span>
          <span className="wt-value">{Math.round(dragNewtons)} N</span>
          <span className="wt-sub">Cd {aero.cd.toFixed(3)}</span>
        </div>
        <div className="wt-readout">
          <span className="wt-label">Aero balance</span>
          <span className="wt-value">{(aero.frontShare * 100).toFixed(1)}% front</span>
          <span className="wt-sub">target 40%</span>
        </div>
        <div className="wt-readout">
          <span className="wt-label">Cl / Cd</span>
          <span className="wt-value">{aero.cl.toFixed(3)} / {aero.cd.toFixed(3)}</span>
          <span className="wt-sub">efficiency {(aero.cl / aero.cd).toFixed(2)}</span>
        </div>
        <div className="wt-readout">
          <span className="wt-label">vMax (theoretical)</span>
          <span className="wt-value">{aero.vMax} km/h</span>
          <span className="wt-sub">dry, low fuel</span>
        </div>
        <div className="wt-readout">
          <span className="wt-label">Downforce @ 300</span>
          <span className="wt-value">{aero.downforceAt300} kg</span>
          <span className="wt-sub">reference speed</span>
        </div>
      </div>

      {/* Legend / explanation */}
      <div className="wt-legend">
        <div className="wt-legend-item">
          <span className="wt-legend-color" style={{ background: "linear-gradient(90deg, #338ced, #e76624)" }} />
          <span>Streamlines = coloured by local speed (blue → orange)</span>
        </div>
        <div className="wt-legend-item">
          <span className="wt-legend-color" style={{ background: "#e10600" }} />
          <span>Red arrow = drag force (rearward)</span>
        </div>
        <div className="wt-legend-item">
          <span className="wt-legend-color" style={{ background: "#28c8b4" }} />
          <span>Teal arrow = downforce (downward)</span>
        </div>
        <div className="wt-legend-item">
          <span className="wt-legend-color" style={{ background: "#f2c230" }} />
          <span>Yellow arrow = lift (upward, when balance is off)</span>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- */
/* Test section walls — the wind tunnel enclosure                    */
/* ---------------------------------------------------------------- */

function TestSection() {
  return (
    <group>
      {/* Floor with moving texture to suggest flow */}
      <mesh position={[0, -2.5, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 16, 1, 1]} />
        <meshStandardMaterial
          color="#1a1d22"
          metalness={0.1}
          roughness={0.9}
          opacity={0.3}
          transparent
        />
      </mesh>

      {/* Ceiling */}
      <mesh position={[0, 5.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[24, 16, 1, 1]} />
        <meshStandardMaterial color="#1a1d22" metalness={0.1} roughness={0.9} opacity={0.15} transparent side={2} />
      </mesh>

      {/* Side walls (semi-transparent) */}
      <mesh position={[12, 1.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <planeGeometry args={[16, 8, 1, 1]} />
        <meshStandardMaterial color="#23272e" metalness={0.05} roughness={0.95} opacity={0.08} transparent side={2} />
      </mesh>
      <mesh position={[-12, 1.5, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <planeGeometry args={[16, 8, 1, 1]} />
        <meshStandardMaterial color="#23272e" metalness={0.05} roughness={0.95} opacity={0.08} transparent side={2} />
      </mesh>

      {/* Contraction cone hint at inlet */}
      <mesh position={[13, 1.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[4, 3.5, 6, 8]} />
        <meshStandardMaterial color="#2c313a" metalness={0.2} roughness={0.8} opacity={0.12} transparent side={2} />
      </mesh>

      {/* Diffuser hint at outlet */}
      <mesh position={[-13, 1.5, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[3.5, 4, 6, 8]} />
        <meshStandardMaterial color="#2c313a" metalness={0.2} roughness={0.8} opacity={0.12} transparent side={2} />
      </mesh>

      {/* Ground plane grid lines */}
      <group position={[0, -2.49, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        {[-10, -6, -2, 2, 6, 10].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <planeGeometry args={[0.02, 16]} />
            <meshBasicMaterial color="#333942" transparent opacity={0.4} />
          </mesh>
        ))}
        {[-6, -2, 2, 6].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <planeGeometry args={[24, 0.02]} />
            <meshBasicMaterial color="#333942" transparent opacity={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/* ---------------------------------------------------------------- */
/* Airflow particle field                                            */
/* ---------------------------------------------------------------- */

interface AirflowFieldProps {
  windKmh: number
  mode: "streamlines" | "smoke"
  particleCount: number
  paused: boolean
  setup: Setup
}

function AirflowField({ windKmh, mode, particleCount, paused, setup }: AirflowFieldProps) {
  const windMs = windKmh / 3.6
  const aero = aeroOf(setup)

  // Build a flow field around the car: sample points in a volume, compute
  // velocity vectors accounting for the car's disturbance.
  // We precompute positions and base velocities, then animate in useFrame.
  const flowData = useMemo(() => buildFlowField(windMs, aero, particleCount), [windMs, aero, particleCount])

  return (
    <group>
      {mode === "streamlines" ? (
        <Streamlines data={flowData} windMs={windMs} paused={paused} />
      ) : (
        <Smoke data={flowData} windMs={windMs} paused={paused} />
      )}
    </group>
  )
}

/** Precomputed flow field data for the particle system */
interface FlowParticle {
  basePos: THREE.Vector3
  velocity: THREE.Vector3
  speedRatio: number // 0..1 relative to freestream
  seed: number
  lineIndex: number
  positionInLine: number
}

function buildFlowField(windMs: number, aero: AeroReadout, count: number): FlowParticle[] {
  const particles: FlowParticle[] = []
  const lines = 24
  const perLine = Math.ceil(count / lines)

  // Car dimensions (approximate from CarModel)
  const carLength = 5.6
  const carWidth = 2.0
  const carHeight = 1.0

  // Volume: upstream 6m, downstream 12m, ±4m wide, 0..3m high
  const xMin = 3, xMax = -9
  const zMin = -4, zMax = 4
  const yMin = 0.05, yMax = 3

  for (let line = 0; line < lines; line++) {
    const lineZ = zMin + (zMax - zMin) * (line / (lines - 1))
    const lineY = yMin + (yMax - yMin) * (line % 8) / 7

    for (let i = 0; i < perLine; i++) {
      const t = i / Math.max(1, perLine - 1)
      const baseX = xMin + (xMax - xMin) * t
      const basePos = new THREE.Vector3(baseX, lineY, lineZ)

      // Compute local velocity at this point
      const velocity = sampleFlowVelocity(basePos, windMs, aero, carLength, carWidth, carHeight)
      const speedRatio = velocity.length() / windMs

      particles.push({
        basePos,
        velocity,
        speedRatio: Math.min(1.5, speedRatio),
        seed: Math.random() * 1000,
        lineIndex: line,
        positionInLine: t,
      })
    }
  }
  return particles
}

/**
 * Sample the airflow velocity at a point, accounting for the car's presence.
 * Uses a simple potential-flow-inspired model: the car is a 3D source/sink
 * doublet that deflects streamlines, with ground effect and wing downwash.
 */
function sampleFlowVelocity(
  pos: THREE.Vector3,
  windMs: number,
  aero: AeroReadout,
  _carLen: number,
  carWid: number,
  carHgt: number
): THREE.Vector3 {
  const v = new THREE.Vector3(windMs, 0, 0) // Freestream along +X
  const rel = pos.clone() // Car at origin

  // In the car's frame, flow comes from +X. The car disturbs it.
  // Distance from car centreline
  const dx = rel.x
  const dy = rel.y
  const dz = rel.z
  const r2 = dy * dy + dz * dz
  const r = Math.sqrt(r2)

  // Simple 3D doublet for the body blockage
  // Strength scales with frontal area and speed
  const bodyStrength = (carWid * carHgt * 0.6) * windMs
  if (r > 0.15) {
    const invR3 = 1 / (r * r * r)
    // Doublet: velocity induced by a source-sink pair
    v.y -= bodyStrength * dy * invR3
    v.z -= bodyStrength * dz * invR3
    v.x += bodyStrength * (2 * dx * dx - r2) * invR3 / Math.max(0.5, Math.abs(dx))
  }

  // Ground effect: image doublet below ground plane
  const dyGround = dy + 2 * 0.09 // 9cm ride height approx
  const rGround2 = dyGround * dyGround + dz * dz
  if (rGround2 > 0.05) {
    const invR3 = 1 / (rGround2 * Math.sqrt(rGround2))
    const groundStrength = bodyStrength * 0.7
    v.y += groundStrength * dyGround * invR3 // Upwash from ground
    v.z += groundStrength * dz * invR3
  }

  // Front wing downwash (strong vortex pair at y~0.17, z~±0.85)
  const fwY = 0.17
  const fwZ = 0.85
  for (const side of [-1, 1]) {
    const dY = dy - fwY
    const dZ = dz - side * fwZ
    const d2 = dY * dY + dZ * dZ + dx * dx * 0.1
    if (d2 > 0.02) {
      const vortexStrength = (aero.cl * 0.15) * windMs * 0.8
      // Vortex induces tangential velocity
      const invD2 = vortexStrength / d2
      v.y -= invD2 * (dZ)
      v.z += invD2 * (dY)
    }
  }

  // Rear wing upwash / downwash
  const rwY = 1.0
  const rwZ = 0.65
  for (const side of [-1, 1]) {
    const dY = dy - rwY
    const dZ = dz - side * rwZ
    const d2 = dY * dY + dZ * dZ + dx * dx * 0.1
    if (d2 > 0.02) {
      const vortexStrength = (aero.cl * 0.22) * windMs * 1.0
      const invD2 = vortexStrength / d2
      v.y += invD2 * (dZ) // Opposite sign = upwash
      v.z -= invD2 * (dY)
    }
  }

  // Floor/diffuser suction - accelerates flow under the car
  if (dy < 0.4 && Math.abs(dz) < 0.65 && dx > -2.2 && dx < 0.2) {
    const underStrength = aero.cl * 0.35 * windMs
    const factor = 1 - Math.abs(dz) / 0.65
    v.x += underStrength * factor * (1 - dy / 0.4)
    v.y -= underStrength * 0.15 * factor
  }

  // Wake behind the car - deficit and turbulence
  if (dx < -0.5 && dx > -6 && r < 1.8) {
    const wakeFactor = Math.max(0, 1 - (dx + 0.5) / -5.5) // Recovers over ~5m
    const deficit = 0.35 * wakeFactor * Math.exp(-r2 / 1.2)
    v.x *= 1 - deficit
    // Add some spanwise spreading in wake
    v.z *= 1 + deficit * 0.3 * Math.sign(dz)
  }

  return v
}

/* ---------- Streamlines (continuous lines coloured by speed) ---------- */

interface StreamlinesProps {
  data: FlowParticle[]
  windMs: number
  paused: boolean
}

function Streamlines({ data, windMs }: StreamlinesProps) {
  const geometryRef = useRef<THREE.BufferGeometry | null>(null)
  const materialRef = useRef<THREE.LineBasicMaterial | null>(null)

  useEffect(() => {
    // Build line geometry from particle data, grouped by lineIndex
    const lines = new Map<number, THREE.Vector3[]>()
    for (const p of data) {
      if (!lines.has(p.lineIndex)) lines.set(p.lineIndex, [])
      lines.get(p.lineIndex)!.push(p.basePos.clone())
    }

    // Create a single BufferGeometry with all lines as separate draw calls via LineSegments
    const positions: number[] = []
    const colors: number[] = []
    const indices: number[] = []

    let vertexOffset = 0
    for (const [, points] of lines) {
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i]
        const b = points[i + 1]
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z)
        // Colour by speed at midpoint
        const midSpeed = (a.length() + b.length()) / 2 / windMs // rough approx
        const color = speedToColor(Math.min(1, midSpeed))
        colors.push(color.r, color.g, color.b, color.r, color.g, color.b)
        indices.push(vertexOffset, vertexOffset + 1)
        vertexOffset += 2
      }
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
    geom.setIndex(indices)
    geom.computeBoundingSphere()

    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, linewidth: 2 })
    geometryRef.current = geom
    materialRef.current = mat
  }, [data, windMs])

  if (!geometryRef.current || !materialRef.current) return null

  return <primitive object={new THREE.LineSegments(geometryRef.current, materialRef.current)} />
}

function speedToColor(ratio: number): THREE.Color {
  // Blue (slow) -> Teal -> Yellow -> Orange (fast)
  const c = new THREE.Color()
  if (ratio < 0.33) {
    c.setHSL(0.55, 0.8, 0.45) // Blue
  } else if (ratio < 0.66) {
    c.setHSL(0.48, 0.85, 0.5) // Teal
  } else {
    c.setHSL(0.08, 0.9, 0.55) // Orange/Yellow
  }
  return c
}

/* ---------- Smoke (discrete puffs advected by the flow) ---------- */

interface SmokeProps {
  data: FlowParticle[]
  windMs: number
  paused: boolean
}

function Smoke({ data, windMs, paused }: SmokeProps) {
  const puffsRef = useRef<Array<{ pos: THREE.Vector3; age: number; size: number; opacity: number }>>([])

  useFrame((_state, delta) => {
    if (paused) return

    const dt = Math.min(delta, 0.1)
    const newPuffs: typeof puffsRef.current = []

    // Spawn new puffs at the inlet plane
    if (Math.random() < 0.3) {
      for (let i = 0; i < 3; i++) {
        const p = data[Math.floor(Math.random() * data.length)]
        if (p.basePos.x > 2.5) { // Only near inlet
          newPuffs.push({
            pos: p.basePos.clone().add(new THREE.Vector3(
              (Math.random() - 0.5) * 0.2,
              (Math.random() - 0.5) * 0.1,
              (Math.random() - 0.5) * 0.2
            )),
            age: 0,
            size: 0.06 + Math.random() * 0.04,
            opacity: 0.4 + Math.random() * 0.3,
          })
        }
      }
    }

    // Advect existing puffs
    for (const puff of puffsRef.current) {
      // Find nearest flow sample for velocity
      let nearest = data[0]
      let bestDist = Infinity
      for (const p of data) {
        const d = puff.pos.distanceToSquared(p.basePos)
        if (d < bestDist) {
          bestDist = d
          nearest = p
        }
      }
      puff.pos.addScaledVector(nearest.velocity, dt)
      puff.age += dt
      puff.opacity *= 0.985
      puff.size += dt * 0.02

      if (puff.age < 8 && puff.opacity > 0.02 && puff.pos.x > -10) {
        newPuffs.push(puff)
      }
    }
    puffsRef.current = newPuffs
  })

  if (puffsRef.current.length === 0) return null

  // Render as points
  const positions = new Float32Array(puffsRef.current.length * 3)
  const sizes = new Float32Array(puffsRef.current.length)
  const alphas = new Float32Array(puffsRef.current.length)
  const colors = new Float32Array(puffsRef.current.length * 3)

  puffsRef.current.forEach((puff, i) => {
    positions[i * 3] = puff.pos.x
    positions[i * 3 + 1] = puff.pos.y
    positions[i * 3 + 2] = puff.pos.z
    sizes[i] = puff.size
    alphas[i] = puff.opacity
    const c = speedToColor(Math.min(1, puff.pos.length() / windMs))
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  })

  const geom = new THREE.BufferGeometry()
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  geom.setAttribute("size", new THREE.BufferAttribute(sizes, 1))
  geom.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1))
  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3))

  const material = new THREE.PointsMaterial({
    size: 0.08,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    sizeAttenuation: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  // Custom shader to use alpha attribute
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      attribute float alpha;
      attribute float size;
      varying float vAlpha;
      varying float vSize;`
    ).replace(
      "gl_PointSize = size;",
      `gl_PointSize = vSize * (300.0 / -mvPosition.z);`
    ).replace(
      "void main() {",
      `void main() {
      vAlpha = alpha;
      vSize = size;`
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
      varying float vAlpha;`
    ).replace(
      "gl_FragColor = vec4( outgoingLight, diffuseColor.a );",
      `gl_FragColor = vec4( outgoingLight, vAlpha );`
    )
  }

  return <points geometry={geom} material={material} />
}

/* ---------------------------------------------------------------- */
/* Force arrows                                                      */
/* ---------------------------------------------------------------- */

interface ForceArrowsProps {
  aero: AeroReadout
  windKmh: number
}

function ForceArrows({ aero, windKmh }: ForceArrowsProps) {
  const windMs = windKmh / 3.6
  const q = 0.5 * 1.225 * windMs * windMs
  const frontalArea = 1.45

  const dragN = q * aero.cd * frontalArea
  const downforceN = q * aero.cl * frontalArea
  const frontDownforceN = downforceN * aero.frontShare
  const rearDownforceN = downforceN * (1 - aero.frontShare)

  // Lift at front axle if balance is rearward (negative = lift)
  const frontLiftN = frontDownforceN - (downforceN * 0.4)
  const rearLiftN = rearDownforceN - (downforceN * 0.6)

  return (
    <group>
      {/* Drag arrow - rearward at car centre */}
      <ForceArrow
        start={[0, 0.55, 0]}
        direction={[-1, 0, 0]}
        magnitude={dragN}
        maxMagnitude={12000}
        color="#e10600"
        label={`Drag ${Math.round(dragN)} N`}
        lengthScale={0.00035}
      />

      {/* Total downforce arrow - downward at centre */}
      <ForceArrow
        start={[0, 1.1, 0]}
        direction={[0, -1, 0]}
        magnitude={downforceN}
        maxMagnitude={15000}
        color="#28c8b4"
        label={`Downforce ${Math.round(downforceN / 9.81)} kg`}
        lengthScale={0.00022}
      />

      {/* Front axle downforce/lift */}
      {Math.abs(frontLiftN) > 200 && (
        <ForceArrow
          start={[1.85, 0.45, 0]}
          direction={[0, frontLiftN > 0 ? -1 : 1, 0]}
          magnitude={Math.abs(frontLiftN)}
          maxMagnitude={8000}
          color={frontLiftN > 0 ? "#28c8b4" : "#f2c230"}
          label={frontLiftN > 0 ? `Front downforce ${Math.round(frontLiftN / 9.81)} kg` : `Front lift ${Math.round(-frontLiftN / 9.81)} kg`}
          lengthScale={0.00028}
        />
      )}

      {/* Rear axle downforce/lift */}
      {Math.abs(rearLiftN) > 200 && (
        <ForceArrow
          start={[-1.85, 1.0, 0]}
          direction={[0, rearLiftN > 0 ? -1 : 1, 0]}
          magnitude={Math.abs(rearLiftN)}
          maxMagnitude={8000}
          color={rearLiftN > 0 ? "#28c8b4" : "#f2c230"}
          label={rearLiftN > 0 ? `Rear downforce ${Math.round(rearLiftN / 9.81)} kg` : `Rear lift ${Math.round(-rearLiftN / 9.81)} kg`}
          lengthScale={0.00028}
        />
      )}

      {/* Aero balance indicator */}
      <Html center distanceFactor={15} position={[0, 1.8, 0]}>
        <div className="wt-balance-badge" style={{ background: aero.frontShare > 0.43 ? "rgba(225,6,0,0.9)" : aero.frontShare < 0.37 ? "rgba(242,194,48,0.9)" : "rgba(40,200,180,0.9)" }}>
          Balance: {(aero.frontShare * 100).toFixed(1)}% front
        </div>
      </Html>
    </group>
  )
}

interface ForceArrowProps {
  start: [number, number, number]
  direction: [number, number, number]
  magnitude: number
  maxMagnitude: number
  color: string
  label: string
  lengthScale: number
}

function ForceArrow({ start, direction, magnitude, maxMagnitude, color, label, lengthScale }: ForceArrowProps) {
  const clampedMag = Math.min(magnitude, maxMagnitude)
  const length = Math.max(0.4, clampedMag * lengthScale)
  const dir = new THREE.Vector3(...direction).normalize()
  const end = new THREE.Vector3(...start).addScaledVector(dir, length)
  const mid = new THREE.Vector3(...start).addScaledVector(dir, length * 0.5)
  const headPos = end.clone().addScaledVector(dir, -0.18)
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  const euler = new THREE.Euler().setFromQuaternion(quat)

  return (
    <group>
      {/* Arrow shaft */}
      <mesh position={mid.toArray()} rotation={euler.toArray()}>
        <cylinderGeometry args={[0.04, 0.04, length, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} />
      </mesh>
      {/* Arrow head */}
      <mesh position={headPos.toArray()} rotation={euler.toArray()}>
        <coneGeometry args={[0.1, 0.22, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.95} />
      </mesh>
      {/* Label */}
      <Html center distanceFactor={12} position={mid.toArray()}>
        <div className="wt-arrow-label" style={{ color, borderColor: color }}>
          {label}
        </div>
      </Html>
    </group>
  )
}