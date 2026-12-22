/**
 * Car setup — the single source of truth shared by every view.
 *
 * Phase 0 defines the shape and defaults only. The physics model that turns
 * these numbers into lap times arrives in Phase 2.
 * Phase 3 wires plain-English explanations to live physics outputs.
 */

import type { LapResult, AeroReadout } from "../physics/sim"

export type Compound = "soft" | "medium" | "hard" | "intermediate" | "wet"

export interface Setup {
  frontWing: number // degrees, 0–30
  rearWing: number // degrees, 0–45
  suspension: number // front/rear spring stiffness, 1–10
  brakeBalance: number // % of braking at the front, 40–70
  tirePressure: number // psi, 18–30
  compound: Compound
  wetness: number // track wetness, 0–1
}

export const DEFAULT_SETUP: Setup = {
  frontWing: 12,
  rearWing: 20,
  suspension: 5,
  brakeBalance: 54,
  tirePressure: 23,
  compound: "medium",
  wetness: 0,
}

export interface SliderSpec {
  key: Exclude<keyof Setup, "compound">
  label: string
  min: number
  max: number
  step: number
  unit: string
  /** Plain-English note driven by live physics outputs (LapResult + AeroReadout). */
  why: (value: number, setup: Setup, result?: LapResult, aero?: AeroReadout) => string
}

export const SLIDERS: SliderSpec[] = [
  {
    key: "frontWing",
    label: "Front wing angle",
    min: 0,
    max: 30,
    step: 1,
    unit: "°",
    why: (value: number, _setup: Setup, _result?: LapResult, aero?: AeroReadout) => {
      if (!aero) return "Front wing adds front downforce and drag"
      const frontDf = Math.round(aero.downforceAt300 * aero.frontShare)
      const rearDf = Math.round(aero.downforceAt300 * (1 - aero.frontShare))
      return `${value}° front wing gives ~${frontDf} kg front downforce at 300 km/h (rear: ${rearDf} kg). Balance is ${Math.round(aero.frontShare * 100)}% front — ideal is ~40%. Each degree costs ~${aero.vMax > 330 ? "2" : "3"} km/h top speed.`
    },
  },
  {
    key: "rearWing",
    label: "Rear wing angle",
    min: 0,
    max: 45,
    step: 1,
    unit: "°",
    why: (value: number, _setup: Setup, _result?: LapResult, aero?: AeroReadout) => {
      if (!aero) return "Rear wing adds rear downforce and drag"
      const rearDf = Math.round(aero.downforceAt300 * (1 - aero.frontShare))
      const frontDf = Math.round(aero.downforceAt300 * aero.frontShare)
      return `${value}° rear wing gives ~${rearDf} kg rear downforce at 300 km/h (front: ${frontDf} kg). Balance is ${Math.round(aero.frontShare * 100)}% front — ideal is ~40%. Each degree costs ~${aero.vMax > 330 ? "2" : "3"} km/h top speed.`
    },
  },
  {
    key: "suspension",
    label: "Suspension stiffness",
    min: 1,
    max: 10,
    step: 1,
    unit: "",
    why: (value: number, setup: Setup, result?: LapResult, _aero?: AeroReadout) => {
      if (!result) return value > 5 ? "Stiffer holds the aero platform on smooth track" : "Softer keeps tyres planted over bumps"
      const stiff = (setup.suspension - 5.5) / 4.5 // -1 .. +1
      const platformGain = Math.round(stiff * 10.5)
      const cornerLoss = stiff > 0 ? ` but loses ~${Math.round(stiff * 3)} km/h in slow corners` : ""
      return `${value}/10 stiffness ${stiff > 0 ? "raises" : "lowers"} the aero platform by ~${Math.abs(platformGain)}%${cornerLoss}. ${result.gripBase > 1.2 ? "High grip setup — stiff helps." : "Lower grip — soft may find more time."}`
    },
  },
  {
    key: "brakeBalance",
    label: "Brake balance (front)",
    min: 40,
    max: 70,
    step: 1,
    unit: "%",
    why: (value: number, setup: Setup, result?: LapResult, _aero?: AeroReadout) => {
      if (!result) return "Bias follows load transfer under braking — 54% is neutral for this car"
      const deviation = Math.abs(setup.brakeBalance - 54)
      const penalty = Math.min(0.25, Math.pow(deviation / 14, 1.6) * 0.12)
      const pct = Math.round(penalty * 100)
      return `${value}% front brake bias — load transfer at speed wants ~54%. You are ${deviation}% ${setup.brakeBalance > 54 ? "forward" : "rearward"} of neutral, costing ~${pct}% braking grip. ${result.peakBrakeG > 4.8 ? "Hard braking zones amplify this." : "Moderate braking zones forgive small errors."}`
    },
  },
  {
    key: "tirePressure",
    label: "Tire pressure",
    min: 18,
    max: 30,
    step: 0.5,
    unit: " psi",
    why: (value: number, _setup: Setup, result?: LapResult, _aero?: AeroReadout) => {
      if (!result) return "Pressure changes the contact patch and how hot the tires run"
      const dp = value - 22.5
      const pressureEffect = dp > 0 ? 1 - dp * 0.017 : 1 - -dp * 0.028
      const direction = dp > 0 ? "over-inflated" : dp < 0 ? "under-inflated" : "at reference"
      return `${value} psi is ${direction} (reference 22.5 psi). Contact patch ${pressureEffect < 1 ? "shrinks" : "is optimal"} — grip multiplier ~${(pressureEffect * 100).toFixed(0)}%. Tyre temp avg: ${result.tireTempAvg}°C (peak ${result.tireTempMax}°C). ${result.tireTempAvg > 100 ? "Running hot — consider lower pressure." : result.tireTempAvg < 80 ? "Running cold — consider higher pressure." : "In the window."}`
    },
  },
  {
    key: "wetness",
    label: "Track wetness",
    min: 0,
    max: 1,
    step: 0.05,
    unit: "",
    why: (value: number, setup: Setup, result?: LapResult, _aero?: AeroReadout) => {
      if (!result) return value > 0.5 ? "Water on the track cuts grip, most of all on slick tires" : "Track is mostly dry"
      const isWetCompound = setup.compound === "intermediate" || setup.compound === "wet"
      const mismatch = Math.abs(value - (isWetCompound ? 0.6 : 0))
      const penalty = isWetCompound ? mismatch * 0.12 : mismatch * 0.62
      return `Track wetness ${(value * 100).toFixed(0)}% on ${setup.compound} tyres. ${isWetCompound ? "Grooved tyres like this." : "Slicks hate water."} Grip penalty ~${Math.round(penalty * 100)}%. ${result.gripBase < 1.0 ? "Low base grip — lap time will suffer." : "Decent grip despite conditions."}`
    },
  },
]

export const COMPOUNDS: { key: Compound; label: string }[] = [
  { key: "soft", label: "Soft" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Hard" },
  { key: "intermediate", label: "Inter" },
  { key: "wet", label: "Wet" },
]

export function clampSetup(s: Setup): Setup {
  const out = { ...s }
  for (const spec of SLIDERS) {
    const v = out[spec.key]
    out[spec.key] = Math.min(spec.max, Math.max(spec.min, v))
  }
  return out
}

export function isBaseline(s: Setup): boolean {
  return (
    SLIDERS.every((spec) => s[spec.key] === DEFAULT_SETUP[spec.key]) &&
    s.compound === DEFAULT_SETUP.compound
  )
}

export function formatLapTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—"
  const m = Math.floor(seconds / 60)
  const s = seconds - m * 60
  return `${m}:${s.toFixed(2).padStart(5, "0")}`
}

export function formatDelta(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—"
  const sign = seconds > 0.005 ? "+" : seconds < -0.005 ? "−" : "±0.00"
  const abs = Math.abs(seconds).toFixed(2)
  return seconds === 0 || Math.abs(seconds) < 0.005 ? sign : `${sign}${abs}`
}
