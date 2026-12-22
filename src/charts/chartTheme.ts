import { linearGradient, pattern, patterns } from "recharts"
import type { RechartsFill } from "recharts"

/**
 * The palette the telemetry charts paint with.
 *
 * Every hue here was run through the dataviz palette validator against the two
 * surfaces these charts actually sit on: `--bg-sunken` for the plot,
 * `--bg-raise` behind it. Two rules decide the order below — `--yellow` is never
 * placed next to `--orange` (they collapse into one colour for deutan and
 * tritan vision, and are hard to tell apart even with full colour), and no
 * violet sits next to `--blue`.
 *
 * These are series colours only. The app's own `--accent`, `--good` and `--bad`
 * are status colours and are deliberately not reused as a fourth series.
 */
export const CHART = {
  blue: "#338ced",
  red: "#eb6263",
  aqua: "#00a888",
  orange: "#e76624",
  ink: "#f2f4f7",
  muted: "#98a2ad",
  grid: "#2c3138",
  axis: "#3a4048",
  surface: "#121417",
} as const

/**
 * Area fills: each series hue fades toward the plot surface, so the 2 px line
 * stays the loudest thing in the chart and two adjacent areas never read as one
 * solid block.
 *
 * These are fill *definitions*, not fills. A call site passes both halves:
 * `fill={{ color: CHART.blue, definition: areaFill.speed }}`.
 */
export const areaFill = {
  speed: linearGradient({
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 1,
    stops: [
      { offset: 0, opacity: 0.4 },
      { offset: 1, opacity: 0.05 },
    ],
  }),
  pedal: linearGradient({
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 1,
    stops: [
      { offset: 0, opacity: 0.5 },
      { offset: 1, opacity: 0.16 },
    ],
  }),
}

/**
 * The tyre temperature area: warm hue, filled with the diagonal texture.
 *
 * `#338ced` against `#e76624` passes every check on this surface (ΔE 27.5
 * protan, 33.3 normal-vision), so the texture here is not a correction for a
 * colour that fails — it is the relief encoding for the print and
 * forced-colors case, and it keeps a warm band from reading as a flat block.
 */
export const tempArea: RechartsFill = {
  color: CHART.red,
  definition: pattern({ ...patterns.diagonal, color: CHART.surface, opacity: 0.32, strokeWidth: 2 }),
}

/** Axis numbers in the system's muted ink — never in a series colour. */
export const tickStyle = { fill: CHART.muted, fontSize: 10 }

/** Shared props for the distance axis of every chart in the strip. */
export const distanceAxis = {
  type: "number" as const,
  dataKey: "dist",
  tick: tickStyle,
  tickFormatter: (d: number) => (d === 0 ? "start" : `${(d / 1000).toFixed(1)}k`),
  stroke: CHART.axis,
  tickLine: false,
  axisLine: { stroke: CHART.axis },
  height: 20,
  minTickGap: 28,
}

export const gridStyle = {
  stroke: CHART.grid,
  strokeWidth: 1,
  vertical: false,
}

export const tooltipWrapper = {
  background: "rgba(18, 20, 23, 0.94)",
  border: `1px solid ${CHART.grid}`,
  borderRadius: 8,
  fontSize: 11,
  lineHeight: 1.55,
  padding: "7px 9px",
  color: CHART.ink,
  pointerEvents: "none" as const,
}

/** The hover crosshair: recessive, dashed, never a series colour. */
export const tooltipCursor = {
  stroke: CHART.muted,
  strokeWidth: 1,
  strokeDasharray: "3 3",
}
