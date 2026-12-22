/**
 * Apex Park — a fictional circuit, defined as straights joined by constant-
 * radius arcs (filleted corners). Pure maths, no Three.js, so the Phase 2
 * physics loop and the 3D renderer read the exact same geometry.
 *
 * Convention: positions are (x, z) on the ground plane. A heading is measured
 * counter-clockwise from +x, so a direction is (cos h, sin h) and left of a
 * heading is heading + 90°. Positive turn angle = left-hand corner.
 */

export const TRACK_NAME = "Apex Park Circuit"

/** Half-width of the racing surface. */
export const HALF_WIDTH = 6.5

/** Sampling resolution along the centreline. */
const STEP = 1.5

const WAYPOINTS: [number, number][] = [
  [0, 0],
  [700, 0],
  [860, 200],
  [820, 420],
  [620, 520],
  [300, 560],
  [120, 420],
  [170, 250],
  [60, 150],
]

/** Fillet radius at each waypoint. */
const RADII = [65, 140, 120, 130, 150, 100, 70, 80, 160]

export interface TrackSample {
  /** Distance from the start/finish line, running the racing direction. */
  dist: number
  x: number
  z: number
  heading: number
  /** Signed curvature, 1/radius. Zero on a straight. */
  curvature: number
  /** Side of the inside kerb, in the frame of the racing direction:
   *  +1 left, -1 right, 0 none. */
  kerb: -1 | 0 | 1
  /** Turn number this sample belongs to, 0 on a straight. */
  turn: number
}

export interface TrackCorner {
  index: number
  label: string
  startDist: number
  apexDist: number
  endDist: number
  radius: number
  /** Signed turn angle in radians. */
  angle: number
  isHairpin: boolean
}

export interface Track {
  name: string
  length: number
  samples: TrackSample[]
  corners: TrackCorner[]
  /** Sector 1 and 2 boundary distances, measured from the start line. */
  sectorMarks: [number, number]
  /** Distance of the longest straight, for commentary. */
  longestStraight: number
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
}

/* ------------------------------------------------------------------ */
/* Vector helpers                                                      */
/* ------------------------------------------------------------------ */

const sub = (a: [number, number], b: [number, number]): [number, number] => [
  a[0] - b[0],
  a[1] - b[1],
]
const len = (a: [number, number]) => Math.hypot(a[0], a[1])
const norm = (a: [number, number]): [number, number] => {
  const l = len(a)
  return l > 0 ? [a[0] / l, a[1] / l] : [1, 0]
}
const cross = (a: [number, number], b: [number, number]) =>
  a[0] * b[1] - a[1] * b[0]
const dot = (a: [number, number], b: [number, number]) =>
  a[0] * b[0] + a[1] * b[1]
/** Rotate 90° counter-clockwise, i.e. to the left of a direction. */
const left = (a: [number, number]): [number, number] => [-a[1], a[0]]

const wrapAngle = (a: number) => {
  let h = a
  while (h > Math.PI) h -= 2 * Math.PI
  while (h < -Math.PI) h += 2 * Math.PI
  return h
}

const turnAngle = (a: [number, number], b: [number, number], c: [number, number]) => {
  const dirIn = norm(sub(b, a))
  const dirOut = norm(sub(c, b))
  return wrapAngle(Math.atan2(cross(dirIn, dirOut), dot(dirIn, dirOut)))
}

/* ------------------------------------------------------------------ */
/* Builder                                                             */
/* ------------------------------------------------------------------ */

interface RawSegment {
  kind: "straight" | "arc"
  turn: number
  radius: number
  angle: number
  pts: { x: number; z: number; heading: number }[]
  length: number
}

function buildSegments(): { segs: RawSegment[]; problems: string[] } {
  const n = WAYPOINTS.length
  const problems: string[] = []

  // First pass: corner geometry, so straights can be checked against it.
  const angles: number[] = []
  for (let i = 0; i < n; i++) {
    angles.push(turnAngle(WAYPOINTS[(i - 1 + n) % n], WAYPOINTS[i], WAYPOINTS[(i + 1) % n]))
  }

  // A fillet is tangent to both legs of its corner, at distance d from the
  // vertex on each. So on any leg, the two corners it joins must fit:
  // d[i] + d[i+1] <= length of that leg.
  const dOf = RADII.map((r, i) => r * Math.tan(Math.abs(angles[i]) / 2))

  const corners: {
    turn: number
    angle: number
    radius: number
    d: number
    t1: [number, number]
    t2: [number, number]
    center: [number, number]
  }[] = []

  for (let i = 0; i < n; i++) {
    const A = WAYPOINTS[(i - 1 + n) % n]
    const B = WAYPOINTS[i]
    const C = WAYPOINTS[(i + 1) % n]
    const angle = angles[i]
    const r = RADII[i]
    const legIn = len(sub(B, A))
    const legOut = len(sub(C, B))
    const d = dOf[i]

    if (Math.abs(angle) < 1e-4) {
      problems.push(`corner ${i + 1}: straight-through waypoint, not a corner`)
      continue
    }
    if (d + dOf[(i - 1 + n) % n] > legIn * 0.92) {
      problems.push(
        `leg into corner ${i + 1} is too short: ${legIn.toFixed(1)} m must hold ${
          (d + dOf[(i - 1 + n) % n]).toFixed(1)
        } m of fillet`,
      )
    }
    if (d + dOf[(i + 1) % n] > legOut * 0.92) {
      problems.push(
        `leg out of corner ${i + 1} is too short: ${legOut.toFixed(1)} m must hold ${
          (d + dOf[(i + 1) % n]).toFixed(1)
        } m of fillet`,
      )
    }

    const dirIn = norm(sub(B, A))
    const dirOut = norm(sub(C, B))
    const t1: [number, number] = [B[0] - dirIn[0] * d, B[1] - dirIn[1] * d]
    const t2: [number, number] = [B[0] + dirOut[0] * d, B[1] + dirOut[1] * d]
    const side = angle > 0 ? 1 : -1
    const nrm = left(dirIn)
    corners.push({
      turn: i + 1,
      angle,
      radius: r,
      d,
      t1,
      t2,
      center: [t1[0] + nrm[0] * r * side, t1[1] + nrm[1] * r * side],
    })
  }

  if (problems.length) return { segs: [], problems }

  const segs: RawSegment[] = []

  for (let i = 0; i < corners.length; i++) {
    const cur = corners[i]
    const prev = corners[(i - 1 + corners.length) % corners.length]

    // Straight: previous corner exit -> this corner entry.
    const from = prev.t2
    const to = cur.t1
    const straightLen = len(sub(to, from))
    if (straightLen > 0.01) {
      const dir = norm(sub(to, from))
      const h = Math.atan2(dir[1], dir[0])
      const steps = Math.max(1, Math.round(straightLen / STEP))
      const pts: RawSegment["pts"] = []
      for (let s = 0; s < steps; s++) {
        const t = (s / steps) * straightLen
        pts.push({ x: from[0] + dir[0] * t, z: from[1] + dir[1] * t, heading: h })
      }
      segs.push({ kind: "straight", turn: 0, radius: Infinity, angle: 0, pts, length: straightLen })
    }

    // Arc: entry -> exit.
    const arcLen = Math.abs(cur.angle) * cur.radius
    const steps = Math.max(2, Math.round(arcLen / STEP))
    const a0 = Math.atan2(cur.t1[1] - cur.center[1], cur.t1[0] - cur.center[0])
    const pts: RawSegment["pts"] = []
    for (let s = 0; s < steps; s++) {
      const a = a0 + (cur.angle * s) / steps
      pts.push({
        x: cur.center[0] + cur.radius * Math.cos(a),
        z: cur.center[1] + cur.radius * Math.sin(a),
        heading: a + (cur.angle > 0 ? Math.PI / 2 : -Math.PI / 2),
      })
    }
    segs.push({ kind: "arc", turn: cur.turn, radius: cur.radius, angle: cur.angle, pts, length: arcLen })
  }

  return { segs, problems }
}

export function buildTrack(): Track {
  const { segs, problems } = buildSegments()
  if (problems.length) {
    throw new Error(`Track layout invalid:\n  ${problems.join("\n  ")}`)
  }

  const samples: TrackSample[] = []
  const segStart: number[] = []
  let dist = 0
  let last: { x: number; z: number } | null = null

  for (const seg of segs) {
    segStart.push(samples.length)
    for (const p of seg.pts) {
      if (last) dist += Math.hypot(p.x - last.x, p.z - last.z)
      samples.push({
        dist,
        x: p.x,
        z: p.z,
        heading: p.heading,
        curvature: seg.kind === "arc" ? Math.sign(seg.angle) / seg.radius : 0,
        // A left-hand corner (angle > 0) has its inside — and its kerb — on the
        // driver's left, which this module writes as +1.
        kerb: seg.kind === "arc" ? (seg.angle > 0 ? 1 : -1) : 0,
        turn: seg.turn,
      })
      last = p
    }
  }

  // Close the lap back to the first point.
  const first = segs[0].pts[0]
  const tail = samples[samples.length - 1]
  const length = dist + Math.hypot(first.x - tail.x, first.z - tail.z)

  // Longest straight carries the start/finish line, at its midpoint.
  let longest = 0
  let longestIdx = 0
  segs.forEach((seg, i) => {
    if (seg.kind === "straight" && seg.length > longest) {
      longest = seg.length
      longestIdx = i
    }
  })
  const startSample = segStart[longestIdx] + Math.floor(segs[longestIdx].pts.length / 2)
  const startDist = samples[startSample].dist

  // Corner extents, read before anything is renumbered.
  const cornerList: TrackCorner[] = []
  segs.forEach((seg, i) => {
    if (seg.kind !== "arc" || seg.turn === 0) return
    const i0 = segStart[i]
    const i1 = i0 + seg.pts.length - 1
    cornerList.push({
      index: seg.turn,
      label: `Turn ${seg.turn}`,
      startDist: samples[i0].dist,
      apexDist: samples[i0 + Math.floor(seg.pts.length / 2)].dist,
      endDist: samples[i1].dist,
      radius: seg.radius,
      angle: seg.angle,
      isHairpin: seg.radius <= 80,
    })
  })

  // Shift every distance so 0 is the start/finish line, then rotate the sample
  // array to match. Rotation matters: lookups binary-search on `dist`, so the
  // array has to run monotonically from 0 to the end of the lap.
  const rezero = (d: number) => {
    let v = d - startDist
    if (v < 0) v += length
    return v
  }
  for (const s of samples) s.dist = rezero(s.dist)
  for (const c of cornerList) {
    c.startDist = rezero(c.startDist)
    c.apexDist = rezero(c.apexDist)
    c.endDist = rezero(c.endDist)
  }
  // Array.prototype.rotate is newer than this project needs, so rotate by hand.
  const rotated = samples.slice(startSample).concat(samples.slice(0, startSample))
  samples.length = 0
  for (const s of rotated) samples.push(s)

  cornerList.sort((a, b) => a.startDist - b.startDist)

  // Sector boundaries snapped onto a straight so lap timing reads naturally.
  const snap = (target: number) => {
    let best = target
    let bestScore = Infinity
    for (const s of samples) {
      if (s.curvature !== 0) continue
      const score = Math.abs(s.dist - target)
      if (score < bestScore) {
        bestScore = score
        best = s.dist
      }
    }
    return best
  }

  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity
  for (const s of samples) {
    if (s.x < minX) minX = s.x
    if (s.x > maxX) maxX = s.x
    if (s.z < minZ) minZ = s.z
    if (s.z > maxZ) maxZ = s.z
  }

  return {
    name: TRACK_NAME,
    length,
    samples,
    corners: cornerList,
    sectorMarks: [snap(length / 3), snap((2 * length) / 3)],
    longestStraight: longest,
    bounds: { minX, maxX, minZ, maxZ },
  }
}

/* ------------------------------------------------------------------ */
/* Lookup by lap distance                                              */
/* ------------------------------------------------------------------ */

export function wrapDist(track: Track, d: number): number {
  const L = track.length
  return ((d % L) + L) % L
}

/**
 * Centreline sample at a lap distance. After the rotation in buildTrack the
 * samples run monotonically from 0, so the only gap that wraps is the last one
 * back to the start line — handled as its own interval.
 */
export function sampleAt(track: Track, d: number): TrackSample {
  const s = track.samples
  const dd = wrapDist(track, d)

  // Past the final stored sample: interpolate across the line, last -> first.
  const last = s[s.length - 1]
  if (dd > last.dist) {
    return blend(track, last, s[0], (dd - last.dist) / (track.length - last.dist))
  }

  let lo = 0
  let hi = s.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (s[mid].dist < dd) lo = mid + 1
    else hi = mid
  }
  const b = s[lo]
  const a = lo === 0 ? s[0] : s[lo - 1]
  if (a === b) return { ...b, dist: dd }

  const span = b.dist - a.dist
  const f = span > 0 ? Math.min(1, Math.max(0, (dd - a.dist) / span)) : 0
  return blend(track, a, b, f)
}

function blend(track: Track, a: TrackSample, b: TrackSample, f: number): TrackSample {
  return {
    dist: wrapDist(track, a.dist + (b.dist + (b.dist < a.dist ? track.length : 0) - a.dist) * f),
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    heading: a.heading + wrapAngle(b.heading - a.heading) * f,
    curvature: Math.abs(a.curvature) >= Math.abs(b.curvature) ? a.curvature : b.curvature,
    kerb: f < 0.5 ? a.kerb : b.kerb,
    turn: f < 0.5 ? a.turn : b.turn,
  }
}

/** The corner the car is heading for at a lap distance. */
export function nextCorner(track: Track, d: number): TrackCorner | null {
  const dd = wrapDist(track, d)
  for (const c of track.corners) {
    if (c.startDist > dd) return c
  }
  return track.corners[0] ?? null
}
