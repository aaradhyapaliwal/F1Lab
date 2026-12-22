import { useMemo } from "react"
import { Area, AreaChart, ReferenceArea, ReferenceLine } from "recharts"
import { CHART, tempArea } from "./chartTheme"
import { ChartFrame, ChartPlot, chartMargin } from "./chartFrame"
import type { ChartCursor, ChartDatum } from "./chartFrame"
import type { LapResult, TelemetryFrame } from "../physics/sim"
import type { TrackCorner } from "../three/track"

/** The penalty-free temperature window: below it the tyres are cold, above it they overheat. */
export const GRIP_WINDOW_LOW = 74
export const GRIP_WINDOW_HIGH = 92

/**
 * Tyre temperature around the lap, against the same distance axis as the other
 * two. The shaded band is the window the model gives full grip in; the corners
 * are where the line climbs, so the chart explains itself without a caption.
 *
 * Wear gets its own meter underneath rather than a second y-axis on this one —
 * temperature in °C and wear in % are two different scales, and putting them on
 * one plot would be two charts pretending to be one.
 */
export function TyreChart({
  frames,
  current,
  result,
  corners,
}: {
  frames: TelemetryFrame[]
  current: TelemetryFrame | null
  result: LapResult
  corners: TrackCorner[]
}) {
  const data = useMemo<ChartDatum[]>(() => frames.map((f) => ({ dist: f.dist, temp: f.tireTemp })), [frames])
  const hi = Math.max(GRIP_WINDOW_HIGH + 8, Math.ceil(result.tireTempMax / 10) * 10)
  const cursor: ChartCursor | null = current ? { dist: current.dist, value: current.tireTemp } : null

  return (
    <ChartFrame
      title="Tyre temperature"
      meta={`peak ${result.tireTempMax.toFixed(0)} · average ${result.tireTempAvg.toFixed(0)} °C`}
      yDomain={[GRIP_WINDOW_LOW - 12, hi]}
      yUnit="°C"
      cursor={cursor}
      corners={corners}
      unit={{ temp: "°C" }}
      seriesName={{ temp: "Tyre temp" }}
    >
      {(shared) => (
        <ChartPlot>
          <AreaChart data={data} margin={chartMargin}>
            {shared.grid}
            <ReferenceArea
              y1={GRIP_WINDOW_LOW}
              y2={GRIP_WINDOW_HIGH}
              fill={CHART.aqua}
              fillOpacity={0.12}
              stroke={CHART.aqua}
              strokeOpacity={0.35}
              strokeWidth={1}
              ifOverflow="hidden"
              label={{
                value: "grip window",
                position: "insideBottomLeft",
                fill: CHART.muted,
                fontSize: 9,
              }}
            />
            {shared.corners}
            <ReferenceLine
              y={result.tireTempAvg}
              stroke={CHART.muted}
              strokeWidth={1}
              strokeDasharray="4 4"
              label={{
                value: `${result.tireTempAvg.toFixed(0)}°`,
                position: "insideTopLeft",
                fill: CHART.muted,
                fontSize: 9,
              }}
            />
            {shared.yAxis}
            {shared.xAxis}
            <Area
              type="monotone"
              dataKey="temp"
              name="Tyre temp"
              stroke={CHART.red}
              strokeWidth={2}
              fill={tempArea}
              isAnimationActive={false}
            />
            {shared.cursor}
            {shared.tooltip}
          </AreaChart>
        </ChartPlot>
      )}
    </ChartFrame>
  )
}

/**
 * One lap of tyre life, as a meter. The number the strategy work in Phase 5
 * turns on: how much of the tyre a single lap costs at this setup.
 */
export function TyreLifeMeter({ result }: { result: LapResult }) {
  const used = Math.min(100, result.tireWearEnd)
  return (
    <div className="tyre-meter">
      <div className="tyre-meter-head">
        <span>Tyre life after one lap</span>
        <span className="tyre-meter-value">{used.toFixed(1)} % used</span>
      </div>
      <div
        className="tyre-meter-track"
        role="meter"
        aria-valuenow={Math.round(used)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Tyre used after one lap"
      >
        <span className="tyre-meter-used" style={{ width: `${used}%` }} />
      </div>
      <div className="tyre-meter-foot">{(100 - used).toFixed(1)} % of the tyre left for the next lap</div>
    </div>
  )
}
