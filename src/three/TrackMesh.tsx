import { useMemo } from "react"
import * as THREE from "three"
import { HALF_WIDTH, type Track, type TrackSample } from "./track"

/**
 * Draws a Track as a ribbon of road: asphalt, verges, kerbs on the inside of
 * every corner, a dashed centreline, sector bars and a start/finish box.
 *
 * Everything is generated from the sampled centreline in track.ts, so the road
 * drawn here is the road the Phase 2 physics drives on.
 *
 * Offsets are given as signed distances along the left-hand normal of the
 * racing direction: positive is to the driver's left. A strip is always named
 * (from, to) with from < to, which keeps every quad facing up.
 */

// The car and the circuit are both real scale — a 5.6 m car on a 2.3 km lap —
// so the road uses the same half-width track.ts declares. A 13 m wide road with
// 1.8 m kerbs and a grass verge outside them.
export const ROAD_HALF = HALF_WIDTH
export const KERB_HALF = ROAD_HALF + 1.8
const VERGE_HALF = KERB_HALF + 1.4

const frameAt = (heading: number) => ({
  // Left of heading (cos h, sin h) is (-sin h, cos h).
  nx: -Math.sin(heading),
  nz: Math.cos(heading),
})

function ribbon(track: Track, from: number, to: number): THREE.BufferGeometry {
  const s = track.samples
  const n = s.length
  const pos = new Float32Array(n * 6)

  for (let i = 0; i < n; i++) {
    const p = s[i]
    const f = frameAt(p.heading)
    pos[i * 6] = p.x + f.nx * from
    pos[i * 6 + 1] = 0
    pos[i * 6 + 2] = p.z + f.nz * from
    pos[i * 6 + 3] = p.x + f.nx * to
    pos[i * 6 + 4] = 0
    pos[i * 6 + 5] = p.z + f.nz * to
  }

  const idx: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const a = (n - 1) * 2
  idx.push(a, a + 1, 0, a + 1, 1, 0)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

/**
 * A strip that exists only on runs where `include` is true — kerbs, dashes.
 * Each contiguous run becomes its own set of quads, so straights stay clear.
 */
function patches(
  track: Track,
  include: (s: TrackSample) => boolean,
  from: number,
  to: number,
): THREE.BufferGeometry {
  const s = track.samples
  const pos: number[] = []
  const idx: number[] = []
  let runStart = -1

  const closeRun = (end: number) => {
    if (runStart < 0 || end - runStart < 1) {
      runStart = -1
      return
    }
    const base = pos.length / 3
    for (let i = runStart; i <= end; i++) {
      const p = s[i]
      const f = frameAt(p.heading)
      pos.push(p.x + f.nx * from, 0, p.z + f.nz * from)
      pos.push(p.x + f.nx * to, 0, p.z + f.nz * to)
    }
    const count = end - runStart + 1
    for (let i = 0; i < count - 1; i++) {
      const a = base + i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    runStart = -1
  }

  for (let i = 0; i < s.length; i++) {
    if (include(s[i])) {
      if (runStart < 0) runStart = i
    } else {
      closeRun(i - 1)
    }
  }
  closeRun(s.length - 1)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3))
  geo.setIndex(idx)
  return geo
}

/** A short bar laid across the road, used for sector and start/finish lines. */
function transverseBar(
  track: Track,
  dist: number,
  halfWidth: number,
  alongLength: number,
): THREE.BufferGeometry {
  const s = track.samples.find((sm) => sm.dist >= dist) ?? track.samples[0]
  const f = frameAt(s.heading)
  const fwd = { x: Math.cos(s.heading), z: Math.sin(s.heading) }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([
        s.x - f.nx * halfWidth,
        0,
        s.z - f.nz * halfWidth,
        s.x + f.nx * halfWidth,
        0,
        s.z + f.nz * halfWidth,
        s.x + f.nx * halfWidth + fwd.x * alongLength,
        0,
        s.z + f.nz * halfWidth + fwd.z * alongLength,
        s.x - f.nx * halfWidth + fwd.x * alongLength,
        0,
        s.z - f.nz * halfWidth + fwd.z * alongLength,
      ]),
      3,
    ),
  )
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.computeVertexNormals()
  return geo
}

export interface TrackMeshProps {
  track: Track
  /** Kerbs and verges. */
  detail?: boolean
  /** Centreline, sector bars, start/finish box, turn boards. */
  markings?: boolean
  /** Turn boards are garage-sized at 1. A circuit view needs them a few times
   *  bigger or they are two pixels wide from the overview camera. */
  boardScale?: number
}

export function TrackMesh({ track, detail = true, markings = true, boardScale = 1 }: TrackMeshProps) {
  const geo = useMemo(() => {
    const asphalt = ribbon(track, -ROAD_HALF, ROAD_HALF)
    const vergeLeft = ribbon(track, ROAD_HALF, VERGE_HALF)
    const vergeRight = ribbon(track, -VERGE_HALF, -ROAD_HALF)

    // Inside of a left-hand corner is on the left (kerb === 1), and the
    // reverse for a right-hander, so each side gets its own strip.
    const kerbLeft = patches(track, (s) => s.kerb === 1, ROAD_HALF, KERB_HALF)
    const kerbRight = patches(track, (s) => s.kerb === -1, -KERB_HALF, -ROAD_HALF)
    const stripe = (s: TrackSample) => Math.floor(s.dist / 9) % 2 === 0
    const kerbStripeLeft = patches(track, (s) => s.kerb === 1 && stripe(s), ROAD_HALF, KERB_HALF)
    const kerbStripeRight = patches(track, (s) => s.kerb === -1 && stripe(s), -KERB_HALF, -ROAD_HALF)

    const dash = patches(track, (s) => Math.floor(s.dist / 14) % 2 === 0, -0.16, 0.16)

    return {
      asphalt,
      vergeLeft,
      vergeRight,
      kerbLeft,
      kerbRight,
      kerbStripeLeft,
      kerbStripeRight,
      dash,
      finish: transverseBar(track, 0, ROAD_HALF, 2.5),
      sectors: track.sectorMarks.map((d) => transverseBar(track, d, ROAD_HALF, 2)),
    }
  }, [track])

  const boards = useMemo(
    () =>
      track.corners.map((c) => {
        const s = track.samples.find((sm) => sm.dist >= c.apexDist) ?? track.samples[0]
        const f = frameAt(s.heading)
        // A corner that turns left has its outside on the right.
        const outside = c.angle > 0 ? -1 : 1
        const offset = (KERB_HALF + 1.2 * boardScale) * outside
        return {
          index: c.index,
          isHairpin: c.isHairpin,
          position: [
            s.x + f.nx * offset,
            0.55 * boardScale + 0.25 * (boardScale - 1),
            s.z + f.nz * offset,
          ] as [number, number, number],
          rotationY: -s.heading,
          size: [1.1 * boardScale, 0.55 * boardScale, 0.08 * boardScale] as [number, number, number],
        }
      }),
    [track],
  )

  return (
    <group>
      {/* Surrounding ground, so the road is not floating over nothing. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[2600, 1900]} />
        <meshStandardMaterial color="#171a1f" roughness={1} metalness={0} />
      </mesh>

      <mesh geometry={geo.asphalt} position={[0, 0.006, 0]} receiveShadow>
        <meshStandardMaterial color="#2b2f36" roughness={0.92} metalness={0.02} />
      </mesh>

      {detail ? (
        <>
          <mesh geometry={geo.vergeLeft} position={[0, 0.01, 0]}>
            <meshStandardMaterial color="#20242a" roughness={0.9} />
          </mesh>
          <mesh geometry={geo.vergeRight} position={[0, 0.01, 0]}>
            <meshStandardMaterial color="#20242a" roughness={0.9} />
          </mesh>
          <mesh geometry={geo.kerbLeft} position={[0, 0.014, 0]}>
            <meshStandardMaterial color="#8e1f18" roughness={0.7} />
          </mesh>
          <mesh geometry={geo.kerbRight} position={[0, 0.014, 0]}>
            <meshStandardMaterial color="#8e1f18" roughness={0.7} />
          </mesh>
          <mesh geometry={geo.kerbStripeLeft} position={[0, 0.02, 0]}>
            <meshStandardMaterial color="#d7dbdf" roughness={0.65} />
          </mesh>
          <mesh geometry={geo.kerbStripeRight} position={[0, 0.02, 0]}>
            <meshStandardMaterial color="#d7dbdf" roughness={0.65} />
          </mesh>
        </>
      ) : null}

      {markings ? (
        <>
          <mesh geometry={geo.dash} position={[0, 0.022, 0]}>
            <meshStandardMaterial color="#c9ced4" roughness={0.8} />
          </mesh>
          <mesh geometry={geo.finish} position={[0, 0.026, 0]}>
            <meshStandardMaterial color="#f2f4f7" roughness={0.7} />
          </mesh>
          {geo.sectors.map((g, i) => (
            <mesh key={i} geometry={g} position={[0, 0.024, 0]}>
              <meshStandardMaterial color="#28c8b4" roughness={0.8} />
            </mesh>
          ))}
          {boards.map((b) => (
            <mesh key={b.index} position={b.position} rotation={[0, b.rotationY, 0]}>
              <boxGeometry args={b.size} />
              <meshStandardMaterial
                color={b.isHairpin ? "#e10600" : "#4a525d"}
                emissive={b.isHairpin ? "#e10600" : "#000000"}
                emissiveIntensity={b.isHairpin ? 0.35 : 0}
              />
            </mesh>
          ))}
        </>
      ) : null}
    </group>
  )
}
