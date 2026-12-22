import { useMemo } from "react"
import type { ReactNode } from "react"
import {
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { TooltipContentProps } from "recharts"
import type { TrackCorner } from "../three/track.ts"
import { CHART, distanceAxis, gridStyle, tickStyle, tooltipCursor, tooltipWrapper } from "./chartTheme"

export interface ChartDatum {
  dist: number
  [metric: string]: number
}

export interface ChartCursor {
  dist: number
  value: number
}

/** The already-configured pieces every chart in the strip drops into its own chart element. */
export interface ChartShared {
  grid: ReactNode
  xAxis: ReactNode
  yAxis: ReactNode
  tooltip: ReactNode
  cursor: ReactNode
  corners: ReactNode
}

/** One plot box for all three charts, so one place on the lap is one column in all three. */
export const chartMargin = { top: 14, right: 10, bottom: 0, left: 0 }
export const chartHeight = 148

interface FrameProps {
  title: string
  /** A summary line, or the chart's legend. */
  meta?: ReactNode
  /** Y domain, fixed from the lap result so the axis never jumps mid-lap. */
  yDomain: [number, number]
  yUnit: string
  cursor: ChartCursor | null
  corners: TrackCorner[]
  /** Tooltip units and names, keyed by dataKey. */
  unit: Record<string, string>
  seriesName: Record<string, string>
  /** Receives the shared pieces and returns the whole chart element. */
  children: (shared: ChartShared) => ReactNode
}

export function ChartFrame({ title, meta, yDomain, yUnit, cursor, corners, unit, seriesName, children }: FrameProps) {
  const shared = useSharedAxes(yDomain, yUnit, cursor, corners, unit, seriesName)
  return (
    <section className="chart">
      <header className="chart-head">
        <h3>{title}</h3>
        {meta ? <span className="chart-meta">{meta}</span> : null}
      </header>
      <div className="chart-plot">{children(shared)}</div>
    </section>
  )
}

/** Gives the chart element a width to lay itself out in. */
export function ChartPlot({ children }: { children: ReactNode }) {
  return (
    <ResponsiveContainer width="100%" height={chartHeight}>
      {children}
    </ResponsiveContainer>
  )
}

function useSharedAxes(
  yDomain: [number, number],
  yUnit: string,
  cursor: ChartCursor | null,
  corners: TrackCorner[],
  unit: Record<string, string>,
  seriesName: Record<string, string>,
): ChartShared {
  return useMemo(
    () => ({
      grid: <CartesianGrid {...gridStyle} />,
      xAxis: <XAxis {...distanceAxis} />,
      yAxis: (
        <YAxis
          type="number"
          domain={yDomain}
          ticks={niceTicks(yDomain[0], yDomain[1])}
          tick={tickStyle}
          stroke={CHART.axis}
          tickLine={false}
          axisLine={{ stroke: CHART.axis }}
          width={40}
          label={{ value: yUnit, angle: -90, position: "insideLeft", fill: CHART.muted, fontSize: 9 }}
        />
      ),
      tooltip: <Tooltip cursor={tooltipCursor} wrapperStyle={tooltipWrapper} content={telemetryTooltip(unit, seriesName)} />,
      cursor: cursor ? (
        <ReferenceDot
          x={cursor.dist}
          y={cursor.value}
          r={5}
          fill={CHART.ink}
          stroke={CHART.surface}
          strokeWidth={2}
          ifOverflow="visible"
        />
      ) : null,
      corners: cornerMarks(corners),
    }),
    [yDomain, yUnit, cursor, corners, unit, seriesName],
  )
}

/**
 * Corner apexes on the distance axis, so the speed dip, the pedal spike and the
 * tyre heat all line up with the same place on the lap. Labelled at the
 * hairpins, where there is room for the word; elsewhere they stay quiet marks.
 */
export function cornerMarks(corners: TrackCorner[]): ReactNode {
  return corners.map((c) => (
    <ReferenceLine
      key={c.index}
      x={Math.round(c.apexDist)}
      stroke={c.isHairpin ? CHART.axis : CHART.grid}
      strokeWidth={c.isHairpin ? 1.5 : 1}
      strokeDasharray={c.isHairpin ? undefined : "2 4"}
      ifOverflow="visible"
      label={
        c.isHairpin ? { value: c.label, position: "insideTop", fill: CHART.muted, fontSize: 9 } : undefined
      }
    />
  ))
}

/**
 * A tooltip that reads as telemetry rather than as a legend.
 *
 * The props are deliberately left at Recharts' own `ValueType`/`NameType` rather
 * than narrowed to `<number, string>`: `Tooltip` resolves its generics to those
 * defaults, and a narrowed content function is not assignable to it (its
 * `formatter` halves disagree). The body narrows each entry itself instead.
 */
export function telemetryTooltip(
  unit: Record<string, string>,
  seriesName: Record<string, string>,
): (props: TooltipContentProps) => ReactNode {
  return ({ active, payload, label }) => {
    if (!active || !payload || payload.length === 0) return null
    const metres = Number(label)
    return (
      <div style={tooltipWrapper}>
        <div className="chart-tip-dist">
          {Number.isFinite(metres) ? `${metres.toFixed(0)} m into the lap` : "start / finish"}
        </div>
        {payload.map((entry) => {
          const key = String(entry.dataKey)
          const value = Number(entry.value)
          return (
            <div key={key} className="chart-tip-row">
              <span className="chart-tip-swatch" style={{ background: String(entry.color ?? CHART.muted) }} />
              <span className="chart-tip-name">{seriesName[key] ?? key}</span>
              <span className="chart-tip-value">
                {Number.isFinite(value) ? value.toFixed(1) : "—"}
                {unit[key] ? <span className="chart-tip-unit"> {unit[key]}</span> : null}
              </span>
            </div>
          )
        })}
      </div>
    )
  }
}

/** Four or five round numbers across the domain, so the gridlines land on values a reader can use. */
export function niceTicks(lo: number, hi: number): number[] {
  const span = hi - lo
  if (!(span > 0)) return [lo]
  const raw = span / 4
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? magnitude * 10
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    ticks.push(Math.round(v * 100) / 100)
  }
  return ticks
}
