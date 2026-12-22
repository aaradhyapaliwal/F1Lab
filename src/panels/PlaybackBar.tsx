import { SPEED_OPTIONS, type Simulation } from "../physics/useSimulation.ts"
import { formatLapTime } from "../state/setup.ts"

/**
 * The lap-loop controls.
 *
 * Play/pause, 1x/2x/4x and restart, with the lap position read two ways: as a
 * bar (where the car is around the circuit) and as elapsed time (what the
 * physics says that position cost). At 2x the car covers the same ground in
 * half the real seconds, so the bar and the clock stay in step.
 */
export function PlaybackBar({ sim }: { sim: Simulation }) {
  const { isPlaying, togglePlay, restart, setSpeedMultiplier, speedMultiplier } = sim

  return (
    <div className="playback" role="group" aria-label="Lap playback">
      <button
        className="play-btn"
        onClick={togglePlay}
        aria-pressed={isPlaying}
        title={isPlaying ? "Pause the lap" : "Play the lap"}
      >
        <span className="play-icon" aria-hidden="true">
          {isPlaying ? "❙❙" : "▶"}
        </span>
        {isPlaying ? "Pause" : "Play"}
      </button>

      <div className="speed-row" role="group" aria-label="Playback speed">
        {SPEED_OPTIONS.map((m) => (
          <button
            key={m}
            className="speed-btn"
            onClick={() => setSpeedMultiplier(m)}
            aria-pressed={speedMultiplier === m}
          >
            {m}x
          </button>
        ))}
      </div>

      <button className="restart-btn" onClick={restart} title="Back to the start line">
        Restart
      </button>

      <div className="lap-progress">
        <div className="lap-progress-head">
          <span className="lap-count">Lap {sim.lapCount}</span>
          <span className="lap-clock">
            {formatLapTime(sim.clock)} <span className="lap-clock-total">/ {formatLapTime(sim.lapTime)}</span>
          </span>
        </div>
        <div
          className="lap-bar"
          role="progressbar"
          aria-valuenow={Math.round(sim.progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Position around the lap"
        >
          <span className="lap-bar-fill" style={{ width: `${Math.min(100, sim.progress * 100)}%` }} />
        </div>
      </div>
    </div>
  )
}
