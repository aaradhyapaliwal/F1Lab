import { type TelemetryFrame } from "../physics/sim"

const READOUTS: { key: keyof TelemetryFrame; label: string; unit: string }[] = [
  { key: "speed", label: "Speed", unit: "km/h" },
  { key: "rpm", label: "RPM", unit: "" },
  { key: "gear", label: "Gear", unit: "" },
  { key: "throttle", label: "Throttle", unit: "%" },
  { key: "brake", label: "Braking", unit: "%" },
  { key: "accelG", label: "Accel", unit: "g" },
  { key: "tireTemp", label: "Tire temp", unit: "°C" },
  { key: "tireWear", label: "Tire wear", unit: "%" },
  { key: "fuel", label: "Fuel", unit: "kg" },
  { key: "lapTime", label: "Lap time", unit: "" },
]

export function TelemetryPanel({ frame }: { frame: TelemetryFrame | null }) {
  return (
    <>
      <h2>Live Telemetry</h2>
      <div className="readouts">
        {READOUTS.map((r) => (
          <div className="readout" key={r.key}>
            <div className="label">{r.label}</div>
            <div className="val">
              {frame ? frame[r.key] : "—"}
              {r.unit ? <span className="unit">{r.unit}</span> : null}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
