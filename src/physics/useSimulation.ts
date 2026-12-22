/**
 * The lap loop.
 *
 * `simulateLap` solves a whole lap up front and hands back a frame every
 * ~6 metres. This hook plays those frames back against a wall clock, so 1x/2x/4x
 * mean what they say: at 2x the car covers the same distance in half the real
 * time. Playback is driven by elapsed simulated seconds rather than by counting
 * frames, which keeps the speed honest when the frame count changes with stride.
 *
 * Solving is cheap (a few milliseconds), so every setup change re-solves and the
 * car you are watching is always the car the sliders describe.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { DEFAULT_SETUP, type Setup } from "../state/setup.ts"
import { predictLap, type LapResult, type TelemetryFrame } from "./sim.ts"
import { buildTrack } from "../three/track.ts"
import type { Track } from "../three/track.ts"

/** Wall-clock update rate of the playback loop: ~10 Hz, as the roadmap asks. */
const TICK_MS = 100

export const SPEED_OPTIONS = [1, 2, 4]

export interface Simulation {
  /** the track the lap was solved on, so views and charts share it */
  track: Track
  isPlaying: boolean
  speedMultiplier: number
  /** seconds elapsed in the lap being played */
  clock: number
  /** 0..1 around the lap */
  progress: number
  lapCount: number
  frame: TelemetryFrame | null
  /** every frame of the lap, for the charts */
  frames: TelemetryFrame[]
  result: LapResult
  lapTime: number
  /** s against the baseline setup: negative is quicker */
  delta: number
  baselineTime: number
  togglePlay: () => void
  restart: () => void
  setSpeedMultiplier: (m: number) => void
}

export function useSimulation(setup: Setup): Simulation {
  const track = useMemo(() => buildTrack(), [])

  // One solve per setup: the lap being played, plus the baseline solve the
  // delta in the setup panel is measured against.
  const prediction = useMemo(() => predictLap(setup, DEFAULT_SETUP, track), [setup, track])

  const [isPlaying, setIsPlaying] = useState(true)
  const [speedMultiplier, setSpeedMultiplier] = useState(1)
  const [clock, setClock] = useState(0)
  const [lapCount, setLapCount] = useState(1)

  const lapTime = prediction.lapTime
  const frames = prediction.result.frames

  // The clock lives in a ref so the interval always advances from the true
  // elapsed time, never from a stale render's copy of it.
  const clockRef = useRef(0)

  useEffect(() => {
    // A new setup is a new lap: start it again from the line.
    clockRef.current = 0
    setClock(0)
  }, [lapTime])

  useEffect(() => {
    if (!isPlaying || frames.length === 0) return

    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const dt = Math.min(0.5, (now - last) / 1000) // ignore a throttled tab's catch-up burst
      last = now

      let next = clockRef.current + dt * speedMultiplier
      if (next >= lapTime) {
        next -= lapTime
        setLapCount((n) => n + 1)
      }
      clockRef.current = next
      setClock(next)
    }, TICK_MS)

    return () => clearInterval(timer)
  }, [isPlaying, speedMultiplier, lapTime, frames.length])

  const frameIndex = useMemo(() => frameAt(frames, clock), [frames, clock])
  const frame = frames.length > 0 ? frames[Math.min(frameIndex, frames.length - 1)] : null

  const togglePlay = useCallback(() => setIsPlaying((p) => !p), [])
  const restart = useCallback(() => {
    clockRef.current = 0
    setClock(0)
    setLapCount(1)
  }, [])
  const setSpeed = useCallback((m: number) => setSpeedMultiplier(m), [])

  return {
    track,
    isPlaying,
    speedMultiplier,
    clock,
    progress: lapTime > 0 ? clock / lapTime : 0,
    lapCount,
    frame,
    frames,
    result: prediction.result,
    lapTime,
    delta: prediction.delta,
    baselineTime: prediction.baselineTime,
    togglePlay,
    restart,
    setSpeedMultiplier: setSpeed,
  }
}

/**
 * Frames are stored by lap distance, so the frame for a moment in time is found
 * by walking the `lapTime` field. Frames are dense enough (one every ~6 m) that
 * a linear walk from the previous index is the cheapest thing that stays exact.
 */
function frameAt(frames: TelemetryFrame[], t: number): number {
  if (frames.length === 0) return 0
  let i = 0
  while (i < frames.length - 1 && frames[i + 1].lapTime <= t) i++
  return i
}

/** Re-exported from sim.ts for views. */
export { simulateOnTrack } from "../physics/sim.ts"
