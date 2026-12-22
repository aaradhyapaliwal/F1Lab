import {
  COMPOUNDS,
  SLIDERS,
  isBaseline,
  formatLapTime,
  formatDelta,
  type Setup,
  type SliderSpec,
} from "../state/setup"
import type { LapResult, AeroReadout } from "../physics/sim"

interface Props {
  setup: Setup
  onChange: (part: Partial<Setup>) => void
  onReset: () => void
  lapTime: number
  delta: number
  result?: LapResult
  aero?: AeroReadout
}

/**
 * Car setup panel. Present on screen in every view, so a change made here is
 * immediately visible wherever the user is working.
 *
 * Predicted lap time and delta now use real values from the physics model.
 */
export function SetupPanel({ setup, onChange, onReset, lapTime, delta, result, aero }: Props) {
  const atBaseline = isBaseline(setup)

  return (
    <>
      <h2>Car Setup</h2>
      <p className="hint">
        Adjust the car here. The same values drive every view.
      </p>

      <div className="prediction" aria-live="polite">
        <div className="label">Predicted lap time</div>
        <div className="lap">{formatLapTime(lapTime)}</div>
        <div className={`delta ${delta < -0.005 ? "fast" : delta > 0.005 ? "slow" : "same"}`}>
          {formatDelta(delta)} vs baseline
        </div>
      </div>

      {SLIDERS.map((spec: SliderSpec) => {
        const value = setup[spec.key]
        return (
          <div className="control" key={spec.key}>
            <div className="control-head">
              <label htmlFor={`slider-${spec.key}`}>{spec.label}</label>
              <span className="value">
                {value}
                {spec.unit}
              </span>
            </div>
            <input
              id={`slider-${spec.key}`}
              type="range"
              min={spec.min}
              max={spec.max}
              step={spec.step}
              value={value}
              onChange={(e) => onChange({ [spec.key]: Number(e.target.value) })}
            />
            <div className="why">{spec.why ? spec.why(value, setup, result, aero) : ""}</div>
          </div>
        )
      })}

      <div className="control">
        <div className="control-head">
          <label id="compound-label">Tire compound</label>
        </div>
        <div
          className="compound-row"
          role="group"
          aria-labelledby="compound-label"
        >
          {COMPOUNDS.map((c) => (
            <button
              key={c.key}
              type="button"
              className="compound"
              data-compound={c.key}
              aria-pressed={setup.compound === c.key}
              onClick={() => onChange({ compound: c.key })}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="why">
          {result && aero
            ? `${setup.compound.charAt(0).toUpperCase() + setup.compound.slice(1)} compound: grip multiplier ${result.gripBase.toFixed(2)}×, tyre wear end of lap ${result.tireWearEnd}%, avg temp ${result.tireTempAvg}°C. ${setup.compound === "soft" ? "Peak grip, wears fast." : setup.compound === "hard" ? "Long life, less peak grip." : setup.compound === "intermediate" || setup.compound === "wet" ? "For wet tracks — wrong choice on dry costs ~3% grip." : "Balanced option."}`
            : "Softer compound: more grip, faster wear. Inters and wets are for a wet track."}
        </div>
      </div>

      <button type="button" className="reset" onClick={onReset} disabled={atBaseline}>
        {atBaseline ? "Baseline setup" : "Reset to baseline"}
      </button>
    </>
  )
}
