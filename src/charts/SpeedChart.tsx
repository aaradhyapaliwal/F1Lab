import { useMemo } from "react"
import { Area, AreaChart, ReferenceLine } from "recharts"
import { CHART, areaFill } from "./chartTheme"
import { ChartFrame, ChartPlot, chartMargin } from "./chartFrame"
import type { ChartCursor, ChartDatum } from "./chartFrame"
import type { LapResult, TelemetryFrame } from "../physics/sim"
import type { TrackCorner } from "../three/track"

/**
 * Speed against distance around the lap.
 *
 * One series, so no legend — the shape of the line carries it, and the corner
 * ticks say where each dip belongs. The dashed line is the lap's top speed,
 * labelled once.
 */
export function SpeedChart({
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
  const data = useMemo<ChartDatum[]>(() => frames.map((f) => ({ dist: f.dist, speed: f.speed })), [frames])
  const top = Math.max(20, Math.ceil(result.maxSpeed / 20) * 20)
  const cursor: ChartCursor | null = current ? { dist: current.dist, value: current.speed } : null

  return (
    <ChartFrame
      title="Speed"
      meta={`top ${result.maxSpeed.toFixed(0)} · avg ${result.avgSpeed.toFixed(0)} km/h`}
      yDomain={[0, top]}
      yUnit="km/h"
      cursor={cursor}
      corners={corners}
      unit={{ speed: "km/h" }}
      seriesName={{ speed: "Speed" }}
    >
      {(shared) => (
        <ChartPlot>
          <AreaChart data={data} margin={chartMargin}>
            {shared.grid}
            {shared.corners}
            <ReferenceLine
              y={result.maxSpeed}
              stroke={CHART.muted}
              strokeWidth={1}
              strokeDasharray="4 4"
              label={{
                value: `${result.maxSpeed.toFixed(0)} km/h`,
                position: "insideTopRight",
                fill: CHART.muted,
                fontSize: 9,
              }}
            />
            {shared.yAxis}
            {shared.xAxis}
            <Area
              type="monotone"
              dataKey="speed"
              name="Speed"
              stroke={CHART.blue}
              strokeWidth={2}
              fill={{ color: CHART.blue, definition: areaFill.speed }}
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
