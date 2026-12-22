import { useMemo } from "react"
import { SpeedChart } from "./SpeedChart"
import { PedalChart } from "./PedalChart"
import { TyreChart, TyreLifeMeter } from "./TyreChart"
import { CHART } from "./chartTheme"
import type { LapResult, TelemetryFrame } from "../physics/sim"
import type { Track } from "../three/track"
import { formatLapTime } from "../state/setup"

/**
 * The chart strip under the 3D stage.
 *
 * Three charts, one shared distance axis. They are the same lap seen three
 * ways — how fast, what the pedals did, what the tyres paid — and the white dot
 * on each one is the car's live position, moving with the playback. The
 * simulation solves the whole lap up front, so the shapes are the truth of this
 * setup and the dot is the live part.
 *
 * The tables underneath are the same numbers in text: for anyone using a screen
 * reader, and for reading an exact value a chart cannot give.
 */
export function TelemetryStrip({
  frames,
  current,
  result,
  track,
}: {
  frames: TelemetryFrame[]
  current: TelemetryFrame | null
  result: LapResult
  track: Track
}) {
  // The solve emits one frame every ~6 m. Half of them is plenty for a 400 px
  // wide plot and keeps the redraw at playback speed cheap.
  const chartFrames = useMemo(
    () => frames.filter((_, i) => i % 2 === 0 || i === frames.length - 1),
    [frames],
  )

  return (
    <section className="charts" aria-label="Telemetry charts">
      <div className="charts-grid">
        <SpeedChart frames={chartFrames} current={current} result={result} corners={track.corners} />
        <PedalChart frames={chartFrames} current={current} corners={track.corners} />
        <TyreChart frames={chartFrames} current={current} result={result} corners={track.corners} />
      </div>
      <TyreLifeMeter result={result} />
      <details className="charts-table">
        <summary>Telemetry table — every sampled point of the lap</summary>
        <div className="charts-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Distance</th>
                <th scope="col">Turn</th>
                <th scope="col">Speed km/h</th>
                <th scope="col">Gear</th>
                <th scope="col">RPM</th>
                <th scope="col">Throttle %</th>
                <th scope="col">Brake %</th>
                <th scope="col">Lat g</th>
                <th scope="col">Tyre °C</th>
                <th scope="col">Tyre used %</th>
                <th scope="col">Fuel kg</th>
                <th scope="col">Lap time</th>
              </tr>
            </thead>
            <tbody>
              {chartFrames.map((f) => (
                <tr key={f.dist} data-live={current !== null && f.dist === current.dist ? "true" : undefined}>
                  <th scope="row">{f.dist.toFixed(0)} m</th>
                  <td>{f.turn > 0 ? `T${f.turn}` : "—"}</td>
                  <td>{f.speed.toFixed(0)}</td>
                  <td>{f.gear}</td>
                  <td>{f.rpm}</td>
                  <td>{f.throttle.toFixed(0)}</td>
                  <td>{f.brake.toFixed(0)}</td>
                  <td>{f.latG.toFixed(2)}</td>
                  <td>{f.tireTemp.toFixed(0)}</td>
                  <td>{f.tireWear.toFixed(1)}</td>
                  <td>{f.fuel.toFixed(1)}</td>
                  <td>{formatLapTime(f.lapTime)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="charts-note">
        <span className="charts-note-dot" style={{ background: CHART.ink }} />
        The white dot is the car. All three charts share one distance axis, so a corner sits in the same column in each.
      </p>
    </section>
  )
}
