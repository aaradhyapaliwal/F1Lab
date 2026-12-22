import { useMemo } from "react"
import { Area, AreaChart } from "recharts"
import { CHART, areaFill } from "./chartTheme"
import { ChartFrame, ChartPlot, chartMargin } from "./chartFrame"
import type { ChartCursor, ChartDatum } from "./chartFrame"
import type { TelemetryFrame } from "../physics/sim"
import type { TrackCorner } from "../three/track"

/**
 * Throttle and brake against the same distance axis as the speed chart. Read
 * one band together with the speed line above it and you get the story: how
 * much braking a corner needs, and how early the driver is back on the throttle.
 *
 * Both start from zero rather than stacking. The driver is never on both
 * pedals at once in this model, so a stack would imply a total pedal demand
 * that the simulation does not produce. Each band carries a 2 px stroke in the
 * plot surface colour, which is what keeps them legible where they meet.
 *
 * The two hues are the validated pair for this surface — aqua `#00a888` against
 * orange `#e76624` measures ΔE 12.8 deutan, 33.1 tritan, 27.4 normal vision.
 */
export function PedalChart({
  frames,
  current,
  corners,
}: {
  frames: TelemetryFrame[]
  current: TelemetryFrame | null
  corners: TrackCorner[]
}) {
  const data = useMemo<ChartDatum[]>(
    () => frames.map((f) => ({ dist: f.dist, throttle: f.throttle, brake: f.brake })),
    [frames],
  )
  const cursor: ChartCursor | null = current ? { dist: current.dist, value: current.throttle } : null

  return (
    <ChartFrame
      title="Throttle and brake"
      meta={
        <span className="chart-legend">
          <span className="chart-legend-item">
            <span className="chart-legend-swatch" style={{ background: CHART.orange }} />
            Throttle
          </span>
          <span className="chart-legend-item">
            <span className="chart-legend-swatch" style={{ background: CHART.aqua }} />
            Brake
          </span>
        </span>
      }
      yDomain={[0, 100]}
      yUnit="%"
      cursor={cursor}
      corners={corners}
      unit={{ throttle: "%", brake: "%" }}
      seriesName={{ throttle: "Throttle", brake: "Brake" }}
    >
      {(shared) => (
        <ChartPlot>
          <AreaChart data={data} margin={chartMargin}>
            {shared.grid}
            {shared.corners}
            {shared.yAxis}
            {shared.xAxis}
            <Area
              type="linear"
              dataKey="brake"
              name="Brake"
              stroke={CHART.surface}
              strokeWidth={2}
              fill={{ color: CHART.aqua, definition: areaFill.pedal }}
              isAnimationActive={false}
            />
            <Area
              type="linear"
              dataKey="throttle"
              name="Throttle"
              stroke={CHART.surface}
              strokeWidth={2}
              fill={{ color: CHART.orange, definition: areaFill.pedal }}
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
