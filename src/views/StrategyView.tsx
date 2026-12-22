import React, { useMemo, useState, useCallback } from "react"
import { ComposedChart, XAxis, YAxis, Tooltip, Area, Line, ReferenceDot } from "recharts"
import type { Setup, Compound } from "../state/setup"
import { formatLapTime, formatDelta, DEFAULT_SETUP } from "../state/setup"
import { simulateOnTrack } from "../physics/sim"
import { buildTrack, type Track } from "../three/track"
import { CHART, areaFill, tickStyle, tooltipWrapper, tooltipCursor } from "../charts/chartTheme"
import { ChartFrame, ChartPlot, niceTicks } from "../charts/chartFrame"

const PIT_STOP_TIME = 22 // seconds
const DEFAULT_RACE_LAPS = 50
const TRACK_LENGTH = 2322 // metres per lap at Apex Park Circuit

// Fuel burn per lap (from sim physics: ~3 kg per lap at this circuit)
const FUEL_PER_LAP = 3

interface Strategy {
  name: string
  compound: Compound
  frontWing: number
  rearWing: number
  suspension: number
  brakeBalance: number
  tirePressure: number
  wetness: number
  pitStops: number
  raceLaps: number
}

const STRATEGIES: Strategy[] = [
  {
    name: "One-stop Medium",
    compound: "medium",
    frontWing: 12,
    rearWing: 20,
    suspension: 5,
    brakeBalance: 54,
    tirePressure: 23,
    wetness: 0,
    pitStops: 1,
    raceLaps: DEFAULT_RACE_LAPS,
  },
  {
    name: "Two-stop Hard",
    compound: "hard",
    frontWing: 13,
    rearWing: 25,
    suspension: 7,
    brakeBalance: 52,
    tirePressure: 24,
    wetness: 0,
    pitStops: 2,
    raceLaps: DEFAULT_RACE_LAPS,
  },
  {
    name: "Maximum Attack Soft",
    compound: "soft",
    frontWing: 9,
    rearWing: 15,
    suspension: 3,
    brakeBalance: 58,
    tirePressure: 21,
    wetness: 0,
    pitStops: 3,
    raceLaps: DEFAULT_RACE_LAPS,
  },
]

function stintLapsForCompound(_compound: Compound, totalLaps: number, pitStops: number): number[] {
  const nStints = pitStops + 1
  const base = Math.floor(totalLaps / nStints)
  const remainder = totalLaps % nStints
  return Array.from({ length: nStints }, (_, i) => base + (i < remainder ? 1 : 0))
}

function raceTimeForStrategy(strat: Strategy, track: Track): number {
  const { compound, frontWing, rearWing, suspension, brakeBalance, tirePressure, wetness, pitStops, raceLaps } = strat
  const stintLaps = stintLapsForCompound(compound, raceLaps, pitStops)

  const setup: Setup = {
    frontWing,
    rearWing,
    suspension,
    brakeBalance,
    tirePressure,
    compound,
    wetness,
  }

  let totalTime = 0
  let lapsDone = 0

  for (const stintLength of stintLaps) {
    const prevStintLaps = stintLaps.slice(0, lapsDone).reduce((a, b) => a + b, 0)
    const tireAgeMetres = prevStintLaps * TRACK_LENGTH
    const fuelStart = 90 - lapsDone * FUEL_PER_LAP

    const result = simulateOnTrack(track, setup, {
      tireAge: tireAgeMetres,
      fuelStart: Math.max(0, fuelStart),
    })
    totalTime += result.lapTime * stintLength
    lapsDone += stintLength
  }

  totalTime += pitStops * PIT_STOP_TIME
  return totalTime
}

function gapDataForStrategy(strat: Strategy, track: Track, baseline: Setup): { lap: number; gap: number }[] {
  const { compound, frontWing, rearWing, suspension, brakeBalance, tirePressure, wetness, pitStops, raceLaps } = strat
  const stintLaps = stintLapsForCompound(compound, raceLaps, pitStops)

  const setup: Setup = {
    frontWing,
    rearWing,
    suspension,
    brakeBalance,
    tirePressure,
    compound,
    wetness,
  }

  // Pre-compute baseline lap times per stint for reference
  let lapsDone = 0
  const baselineStintTimes: number[] = []
  for (const stintLength of stintLaps) {
    const prevStintLaps = stintLaps.slice(0, lapsDone).reduce((a, b) => a + b, 0)
    const tireAgeMetres = prevStintLaps * TRACK_LENGTH
    const fuelStart = 90 - lapsDone * FUEL_PER_LAP
    const baseResult = simulateOnTrack(track, baseline, {
      tireAge: tireAgeMetres,
      fuelStart: Math.max(0, fuelStart),
    })
    for (let i = 0; i < stintLength; i++) {
      baselineStintTimes.push(baseResult.lapTime)
    }
    lapsDone += stintLength
  }

  // Now compute the strategy's lap-by-lap gap
  const data: { lap: number; gap: number }[] = []
  lapsDone = 0
  let cumulativeGap = 0

  for (let stintIdx = 0; stintIdx < stintLaps.length; stintIdx++) {
    const stintLength = stintLaps[stintIdx]
    const prevStintLaps = stintLaps.slice(0, stintIdx).reduce((a, b) => a + b, 0)
    const tireAgeMetres = prevStintLaps * TRACK_LENGTH
    const fuelStart = 90 - lapsDone * FUEL_PER_LAP

    const result = simulateOnTrack(track, setup, {
      tireAge: tireAgeMetres,
      fuelStart: Math.max(0, fuelStart),
    })

    // Degradation per lap by compound (seconds per lap)
    const degPerLap = { soft: 0.15, medium: 0.08, hard: 0.04, intermediate: 0.06, wet: 0.05 }[compound] ?? 0.08

    for (let i = 0; i < stintLength; i++) {
      const stratLapTime = result.lapTime + i * degPerLap
      const baseLapTime = baselineStintTimes[lapsDone] ?? result.lapTime
      cumulativeGap += stratLapTime - baseLapTime
      data.push({ lap: lapsDone + 1, gap: cumulativeGap })
      lapsDone++
    }

    // Add pit stop gap as artificial point
    if (stintIdx < stintLaps.length - 1) {
      cumulativeGap += PIT_STOP_TIME
      data.push({ lap: lapsDone + 0.1, gap: cumulativeGap })
    }
  }

  return data
}

// Coarse then fine optimizer to avoid 140k solves
function optimizeStrategy(
  track: Track,
  compound: Compound,
  raceLaps: number,
  pitStops: number,
  wetness: number
): { setup: Setup; time: number } {
  // Stage 1: coarse grid over wings only, fixed mid suspensions/pressures
  const coarseFw = [8, 11, 14, 17, 20]
  const coarseRw = [15, 22, 29, 36, 43]
  const midSusp = 5
  const midBb = 54
  const midTp = 23

  let best: { setup: Setup; time: number } | null = null

  for (const fw of coarseFw) {
    for (const rw of coarseRw) {
      const setup: Setup = { frontWing: fw, rearWing: rw, suspension: midSusp, brakeBalance: midBb, tirePressure: midTp, compound, wetness }
      const strat: Strategy = { ...setup, pitStops, raceLaps, name: "", compound }
      const time = raceTimeForStrategy(strat, track)
      if (!best || time < best.time) best = { setup, time }
    }
  }

  if (!best) {
    const setup: Setup = { ...DEFAULT_SETUP, compound, wetness }
    return { setup, time: raceTimeForStrategy({ ...setup, pitStops, raceLaps, name: "", compound }, track) }
  }

  // Stage 2: refine around the winner
  const fwRange = Math.max(0, best.setup.frontWing - 2)
  const fwMax = Math.min(30, best.setup.frontWing + 2)
  const rwRange = Math.max(0, best.setup.rearWing - 2)
  const rwMax = Math.min(45, best.setup.rearWing + 2)
  const suspRange = Math.max(1, best.setup.suspension - 2)
  const suspMax = Math.min(10, best.setup.suspension + 2)
  const bbRange = Math.max(40, best.setup.brakeBalance - 6)
  const bbMax = Math.min(70, best.setup.brakeBalance + 6)
  const tpRange = Math.max(18, best.setup.tirePressure - 2)
  const tpMax = Math.min(30, best.setup.tirePressure + 2)

  for (let fw = fwRange; fw <= fwMax; fw++) {
    for (let rw = rwRange; rw <= rwMax; rw++) {
      for (let susp = suspRange; susp <= suspMax; susp++) {
        for (let bb = bbRange; bb <= bbMax; bb += 2) {
          for (let tp = tpRange; tp <= tpMax; tp++) {
            const setup: Setup = { frontWing: fw, rearWing: rw, suspension: susp, brakeBalance: bb, tirePressure: tp, compound, wetness }
            const strat: Strategy = { ...setup, pitStops, raceLaps, name: "", compound }
            const time = raceTimeForStrategy(strat, track)
            if (time < best.time) best = { setup, time }
          }
        }
      }
    }
  }

  return best
}

export function StrategyView({ setup }: { setup: Setup }) {
  const track = useMemo(() => buildTrack(), [])
  const [raceLaps, setRaceLaps] = useState(DEFAULT_RACE_LAPS)
  const [wetness, setWetness] = useState(0)
  const [optimizerResults, setOptimizerResults] = useState<Record<string, { setup: Setup; time: number }>>({})
  const [isOptimizing, setIsOptimizing] = useState(false)

  // Baseline is always the current garage setup
  const baseline = setup

  const strategyComps = useMemo(() => {
    return STRATEGIES.map((strat) => {
      const time = raceTimeForStrategy({ ...strat, raceLaps, wetness }, track)
      const referenceTime = raceTimeForStrategy({ ...STRATEGIES[0], raceLaps, compound: STRATEGIES[0].compound, wetness }, track)
      const gap = formatDelta(time - referenceTime)
      return { ...strat, time, gap }
    })
  }, [track, raceLaps, wetness])

  const fastestStrategy = useMemo(() => {
    return strategyComps.reduce((best, s) => (s.time < best.time ? s : best), strategyComps[0])
  }, [strategyComps])

  const gapData = useMemo(() => {
    return strategyComps.map((s) => ({
      name: s.name,
      color: s.compound === "soft" ? CHART.red : s.compound === "medium" ? CHART.aqua : s.compound === "hard" ? CHART.orange : CHART.blue,
      data: gapDataForStrategy({ ...s, raceLaps, wetness }, track, baseline),
    }))
  }, [track, strategyComps, baseline, raceLaps, wetness])

  const runOptimizers = useCallback(async () => {
    setIsOptimizing(true)
    const results: Record<string, { setup: Setup; time: number }> = {}
    const compounds: Compound[] = ["soft", "medium", "hard"]

    for (const compound of compounds) {
      // 1-stop
      const oneStop = optimizeStrategy(track, compound, raceLaps, 1, wetness)
      results[`${compound}-1stop`] = oneStop

      // 2-stop
      const twoStop = optimizeStrategy(track, compound, raceLaps, 2, wetness)
      results[`${compound}-2stop`] = twoStop
    }

    setOptimizerResults(results)
    setIsOptimizing(false)
  }, [track, raceLaps, wetness])

  const compoundLabel: Record<Compound, string> = {
    soft: "Soft",
    medium: "Medium",
    hard: "Hard",
    intermediate: "Inter",
    wet: "Wet",
  }

  // Flatten all gap data for the chart
  const allGapData = useMemo(() => gapData.flatMap((s) => s.data.map((d) => ({ ...d, series: s.name, color: s.color }))), [gapData])

  const maxLap = raceLaps
  const allGaps = allGapData.map((d) => d.gap)
  const minGap = Math.min(0, ...allGaps)
  const maxGap = Math.max(0, ...allGaps)
  const gapDomain: [number, number] = [Math.floor(minGap - 1), Math.ceil(maxGap + 1)]

  return (
    <div className="strategy-view">
      <div className="strategy-header">
        <h2>Race Strategy</h2>
        <div className="strategy-controls">
          <label>
            Race distance
            <input
              type="number"
              min={10}
              max={80}
              value={raceLaps}
              onChange={(e) => setRaceLaps(Number(e.target.value))}
            />
            <span>laps</span>
          </label>
          <label>
            Track condition
            <select value={wetness} onChange={(e) => setWetness(Number(e.target.value))}>
              <option value={0}>Dry</option>
              <option value={0.3}>Damp</option>
              <option value={0.6}>Wet</option>
              <option value={1.0}>Heavy Rain</option>
            </select>
          </label>
          <button className="optimizer-btn" onClick={runOptimizers} disabled={isOptimizing}>
            {isOptimizing ? "Optimizing…" : "Run 1/2-Stop Optimizer"}
          </button>
        </div>
      </div>

      <div className="strategy-grid">
        <section className="strategies-panel">
          <h3>Strategy Comparison</h3>
          <div className="strategy-cards">
            {strategyComps.map((s, i) => (
              <div key={s.name} className={`strategy-card ${i === strategyComps.indexOf(fastestStrategy) ? "best" : ""}`}>
                <div className="strategy-card-header">
                  <span className="strategy-name">{s.name}</span>
                  <span className={`compound-badge ${s.compound}`}>{compoundLabel[s.compound]}</span>
                </div>
                <div className="strategy-setup">
                  <span>FW {s.frontWing} / RW {s.rearWing}</span>
                  <span>Susp {s.suspension} / BB {s.brakeBalance}%</span>
                  <span>Press {s.tirePressure} psi</span>
                </div>
                <div className="strategy-stints">
                  {stintLapsForCompound(s.compound, raceLaps, s.pitStops).map((laps, idx) => (
                    <span key={idx} className="stint-badge">
                      Stint {idx + 1}: {laps} laps
                    </span>
                  ))}
                </div>
                <div className="strategy-time">
                  <span className="time-label">Est. finish</span>
                  <span className="time-value">{formatLapTime(s.time)}</span>
                  <span className={`delta ${i === strategyComps.indexOf(fastestStrategy) ? "fastest" : ""}`}>
                    {i === strategyComps.indexOf(fastestStrategy) ? "Fastest" : s.gap}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="gap-chart-panel">
          <h3>Lap-by-Lap Gap to Baseline</h3>
          <ChartFrame
            title="Gap to Baseline"
            meta={<span className="chart-meta">Positive = slower than baseline</span>}
            yDomain={gapDomain}
            yUnit="s"
            cursor={null}
            corners={[]}
            unit={{}}
            seriesName={gapData.reduce((acc, s) => ({ ...acc, [s.name]: s.name }), {})}
          >
            {(shared) => (
              <ChartPlot>
                <ComposedChart
                  data={allGapData}
                  layout="vertical"
                  margin={{ top: 10, right: 10, bottom: 40, left: 50 }}
                >
                  {shared.grid}
                  <XAxis
                    type="number"
                    dataKey="lap"
                    tickFormatter={(v) => `${v}`}
                    tickLine={false}
                    axisLine={{ stroke: CHART.axis }}
                    tick={tickStyle}
                    interval={0}
                    tickCount={5}
                    ticks={niceTicks(1, maxLap)}
                    width={40}
                  />
                  <YAxis
                    type="number"
                    dataKey="gap"
                    domain={gapDomain}
                    tickFormatter={(v) => (v >= 0 ? `+${v.toFixed(1)}s` : `${v.toFixed(1)}s`)}
                    tickLine={false}
                    axisLine={{ stroke: CHART.axis }}
                    tick={tickStyle}
                    width={60}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null
                      const lap = Number(label)
                      return (
                        <div style={tooltipWrapper}>
                          <div className="chart-tip-dist">Lap {Number.isFinite(lap) ? lap.toFixed(0) : "—"}</div>
                          {payload.map((entry) => {
                            const value = Number(entry.value)
                            const dataKey = String(entry.dataKey)
                            return (
                              <div key={dataKey} className="chart-tip-row">
                                <span className="chart-tip-swatch" style={{ background: String(entry.color ?? CHART.muted) }} />
                                <span className="chart-tip-name">{dataKey}</span>
                                <span className="chart-tip-value">
                                  {value >= 0 ? `+${value.toFixed(2)}s` : `${value.toFixed(2)}s`}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      )
                    }}
                    cursor={tooltipCursor}
                  />
                  {gapData.map((s) => (
                    <React.Fragment key={s.name}>
                      <Area
                        type="monotone"
                        dataKey="gap"
                        data={s.data}
                        stroke={s.color}
                        fill={{ color: s.color, definition: areaFill.speed }}
                        strokeWidth={2}
                        opacity={0.7}
                      />
                      <Line
                        type="monotone"
                        dataKey="gap"
                        data={s.data}
                        stroke={s.color}
                        strokeWidth={2}
                        dot={false}
                      />
                    </React.Fragment>
                  ))}
                  {gapData.flatMap((s) =>
                    s.data.map((d, idx) =>
                      idx % Math.max(1, Math.floor(s.data.length / 6)) === 0 ? (
                        <ReferenceDot key={`${s.name}-${d.lap}`} x={d.lap} y={d.gap} r={4} fill={s.color} stroke="#121417" strokeWidth={1.5} ifOverflow="visible" />
                      ) : null
                    )
                  )}
                </ComposedChart>
              </ChartPlot>
            )}
          </ChartFrame>
          <div className="chart-legend">
            {gapData.map((s) => (
              <span key={s.name} className="legend-item">
                <span className="legend-swatch" style={{ background: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        </section>
      </div>

      {Object.keys(optimizerResults).length > 0 && (
        <section className="optimizer-panel">
          <h3>Optimizer Results — Best Setup per Compound &amp; Stop Count</h3>
          <div className="optimizer-table">
            <table>
              <thead>
                <tr>
                  <th>Compound</th>
                  <th>Stops</th>
                  <th>FW</th>
                  <th>RW</th>
                  <th>Susp</th>
                  <th>BB%</th>
                  <th>Press</th>
                  <th>Finish Time</th>
                  <th>vs Best</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(optimizerResults)
                  .sort(([, a], [, b]) => a.time - b.time)
                  .map(([key, r], idx) => {
                    const [compound, stops] = key.split("-")
                    const bestTime = optimizerResults[Object.keys(optimizerResults)[0]].time
                    const delta = idx === 0 ? "Best" : formatDelta(r.time - bestTime)
                    return (
                      <tr key={key} className={idx === 0 ? "best-row" : ""}>
                        <td><span className={`compound-badge ${compound}`}>{compoundLabel[compound as Compound]}</span></td>
                        <td>{stops.replace("stop", "")}</td>
                        <td>{r.setup.frontWing}</td>
                        <td>{r.setup.rearWing}</td>
                        <td>{r.setup.suspension}</td>
                        <td>{r.setup.brakeBalance}</td>
                        <td>{r.setup.tirePressure}</td>
                        <td>{formatLapTime(r.time)}</td>
                        <td className={idx === 0 ? "delta-best" : ""}>{delta}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}