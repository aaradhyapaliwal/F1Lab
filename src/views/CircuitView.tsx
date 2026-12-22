import { useMemo } from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import { SceneStage } from "../three/SceneStage"
import { TrackMesh } from "../three/TrackMesh"
import { buildTrack, sampleAt } from "../three/track"
import type { TelemetryFrame } from "../physics/sim"

/**
 * Circuit — Phase 1 delivers the track itself: geometry plus the road drawn
 * from it. Phase 2 puts the car on it.
 *
 * The layout is generated once per mount by `buildTrack()`, so the ribbon
 * rendered here and the lap distance the physics will use later come from the
 * same samples. Nothing about this circuit is real: the name, the corner list
 * and the measurements are all invented.
 */
export function CircuitView({ frame }: { frame: TelemetryFrame | null }) {
  const track = useMemo(() => buildTrack(), [])
  const overview = useMemo(() => overviewCamera(track), [track])
  const map = useMemo(() => circuitMap(track), [track])
  const carPos = useMemo(() => frame ? sampleAt(track, frame.dist) : track.samples[0], [frame, track])

  return (
    <>
      <Canvas shadows dpr={[1, 2]} camera={{ position: overview.position, fov: 45 }} gl={{ antialias: true }}>
        <SceneStage grid={false} fog={[600, 2200]} />
        <TrackMesh track={track} boardScale={3} />

        {/* Animated car: follows the track centreline using sampleAt */}
        <group position={[carPos.x, 1, carPos.z]} rotation={[0, -carPos.heading, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2, 0.9, 4.2]} />
            <meshStandardMaterial color="#338ced" />
          </mesh>
        </group>

        <OrbitControls
          makeDefault
          target={overview.center}
          minDistance={30}
          maxDistance={3200}
          maxPolarAngle={Math.PI / 2 - 0.02}
          enableDamping
          dampingFactor={0.08}
        />
      </Canvas>

      <div className="circuit-map">
        <div className="circuit-map-head">
          <span className="circuit-map-name">{track.name}</span>
          <span className="circuit-map-meta">
            {track.length.toFixed(0)} m &middot; {track.corners.length} turns
          </span>
        </div>

        <svg viewBox={map.viewBox} role="img" aria-label={`Layout of ${track.name}`}>
          <polyline points={map.points} className="map-road" />
          <polyline points={map.points} className="map-centre" />
          {map.sectors.map((p, i) => (
            <line key={i} x1={p[0][0]} y1={p[0][1]} x2={p[1][0]} y2={p[1][1]} className="map-sector" />
          ))}
          {map.corners.map((c) => (
            <circle key={c.index} cx={c.x} cy={c.y} r={map.dot} className={c.isHairpin ? "map-pin hairpin" : "map-pin"}>
              <title>{c.label}</title>
            </circle>
          ))}
          <circle cx={map.start[0]} cy={map.start[1]} r={map.dot * 1.6} className="map-start" />
        </svg>

        <ul className="circuit-stats">
          <li>
            Longest straight <b>{track.longestStraight.toFixed(0)} m</b>
          </li>
          <li>
            Sectors <b>{track.sectorMarks.map((d) => `${(d / 1000).toFixed(1)} km`).join(" / ")}</b>
          </li>
        </ul>

        <p className="circuit-note">
          This is Apex Park Circuit, an invented 2.3 km layout with 9 corners.
          The white dot on the map and the car on the track move together with
          the playback bar — drag the bar or hit Play to watch a flying lap.
        </p>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Framing                                                             */
/* ------------------------------------------------------------------ */

/**
 * Park the camera above the middle of the layout, on the side of the start
 * straight, far enough back that the whole circuit is in frame.
 */
function overviewCamera(track: ReturnType<typeof buildTrack>) {
  const b = track.bounds
  const w = b.maxX - b.minX
  const h = b.maxZ - b.minZ
  const cx = (b.minX + b.maxX) / 2
  const cz = (b.minZ + b.maxZ) / 2
  const fit = Math.max(w, h)
  return {
    center: [cx, 0, cz] as [number, number, number],
    position: [cx, fit * 1.15, b.minZ - fit * 0.55] as [number, number, number],
  }
}

/**
 * The same centreline as a flat SVG, for the corner-by-corner reference in the
 * top-right of the stage. z is flipped so the layout reads the way a track map
 * does, with the start straight along the bottom.
 */
function circuitMap(track: ReturnType<typeof buildTrack>) {
  const b = track.bounds
  const pad = 12
  const w = b.maxX - b.minX
  const h = b.maxZ - b.minZ
  const scale = 210 / (w + pad * 2)
  const flip = (p: [number, number]): [number, number] => [
    (p[0] - b.minX + pad) * scale,
    (b.maxZ - p[1] + pad) * scale,
  ]

  const every = 8 // keep the polyline light; samples are 1.5 m apart
  const pts: [number, number][] = []
  for (let i = 0; i < track.samples.length; i += every) pts.push(flip([track.samples[i].x, track.samples[i].z]))
  pts.push(flip([track.samples[0].x, track.samples[0].z]))

  return {
    viewBox: `0 0 210 ${(h + pad * 2) * scale}`,
    points: pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
    corners: track.corners.map((c) => {
      const s = track.samples.find((sm) => sm.dist >= c.apexDist) ?? track.samples[0]
      const [mx, my] = flip([s.x, s.z])
      return { index: c.index, label: c.label, isHairpin: c.isHairpin, x: mx, y: my }
    }),
    sectors: track.sectorMarks.map((d) => {
      const s = track.samples.find((sm) => sm.dist >= d) ?? track.samples[0]
      const f = { nx: -Math.sin(s.heading), nz: Math.cos(s.heading) }
      return [
        flip([s.x - f.nx * 8, s.z - f.nz * 8]),
        flip([s.x + f.nx * 8, s.z + f.nz * 8]),
      ] as [[number, number], [number, number]]
    }),
    start: flip([track.samples[0].x, track.samples[0].z]),
    dot: 2.6,
  }
}
