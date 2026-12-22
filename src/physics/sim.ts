/**
 * F1Lab physics engine — Phase 2.
 *
 * One simplified model, shared by every view. It imports the Phase 1 centreline
 * directly (no Three.js, no React), so the car you see on the circuit and the
 * numbers in the telemetry panel come out of the same maths.
 *
 * The seven rules it is built from:
 *   1. Downforce and drag both scale with the square of speed, and with wing angle.
 *   2. Corner speed is a grip limit: v² / R ≤ mu · g_total, downforce included.
 *   3. Braking and acceleration are limited by grip at each axle and by power.
 *   4. The power unit runs an 8-speed gearbox; RPM follows the gear and the speed.
 *   5. Tyres heat with load, and grip falls when they are outside their window.
 *   6. Tyres wear, and worn tyres are slower.
 *   7. Fuel burns, the mass feeds back into the lap, and every setup control moves
 *      grip, aero or brake force — so it moves all of the above.
 *
 * Solving a lap is a "can I get from here to there" problem, done as a sweep over
 * the centreline: the physical ceiling at every sample, then a forward pass that
 * removes speed the car could not have accelerated to, then a backward pass that
 * removes speed it could not have braked from. Alternating those converges on a
 * profile that is physically reachable everywhere.
 *
 * Everything here is a teaching approximation: the numbers are plausible and move
 * the way real numbers move, but this is not a validated race simulation.
 */

import type { Compound, Setup } from "../state/setup.ts"
import { buildTrack, type TrackSample } from "../three/track.ts"

/* ------------------------------------------------------------------ */
/* Fixed constants                                                     */
/* ------------------------------------------------------------------ */

const RHO = 1.225 // air density, kg/m³
const G = 9.81

const CAR_DRY = 798 // kg, car + driver, no fuel
const FUEL_START = 90 // kg at the start of a qualifying-style lap
const POWER = 630_000 // W at the wheels
const FRONT_AREA = 1.45 // m² — folded into Cl and Cd, so both read as coefficients
const ROLL_K = 0.011 // rolling resistance
const V_MAX = 345 / 3.6 // m/s — nothing in the model goes past this

/**
 * Tyre friction coefficient. F1 rubber is often quoted above 1.5, but that figure
 * is for a small contact patch at low load. At 300 km/h the car has roughly
 * 3,100 kg of total vertical load and pulls about 30 kN of cornering force, so
 * the *effective* coefficient the whole model needs is close to 1.2 — the same
 * number that gives a 140 m corner at 250 km/h and a 70 m corner at 145 km/h.
 */
const MU_BASE = 1.22

/**
 * Real tyres make more grip per newton of load at low load than at high load,
 * which is why a car with a lot of downforce corners faster than mu alone
 * suggests. Folded in as one constant instead of a full tyre model.
 */
const LOAD_SENSITIVITY = 1.12

/** Top speed of each of the eight ratios, km/h. */
const GEAR_TOP = [45, 80, 115, 150, 190, 230, 275, 330].map((kmh) => kmh / 3.6)

const IDEAL_TEMP = 92 // °C, middle of the grip window
const AMBIENT = 26 // °C air temperature
const TRACK_HEAT = 18 // °C the hot racing surface adds before the car does anything
/** °C a rolling tyre makes on a straight, from hysteresis in the carcass. */
const ROLL_HEAT = 12
const TEMP_LAG = 4 // s — how long a tyre takes to respond to a change in load
/** °C of tyre temperature per g of lateral load at racing speed. */
const CORNER_HEAT = 22

/** kg of fuel per joule of engine work, and the watts burned with no throttle. */
const BSFC = 1.5e-7
const ENGINE_IDLE = 70_000

/** Metres a fresh medium set is built for at this circuit's loads. */
const TYRE_METRES = 30_000

/** Frames recorded per lap: one every ~6 m on this circuit. */
const FRAME_STRIDE = 4

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
const round1 = (x: number) => Math.round(x * 10) / 10
const round2 = (x: number) => Math.round(x * 100) / 100

/* ------------------------------------------------------------------ */
/* Rules 5, 6 and 7 — what each control becomes as a number            */
/* ------------------------------------------------------------------ */

const COMPOUND_GRIP: Record<Compound, number> = {
  soft: 1.12,
  medium: 1.0,
  hard: 0.92,
  intermediate: 0.98,
  wet: 1.0,
}

/**
 * The track state each compound is designed for. A slick wants a dry track, an
 * intermediate wants damp, a full wet tyre wants standing water. Being on the
 * wrong one of those is most of what "wrong tyre for the conditions" means: a
 * full wet set on a dry track is not soft rubber, it just has grooves where it
 * wants smooth asphalt, so it costs a few tenths rather than a minute.
 */
const COMPOUND_WET_OPTIMUM: Record<Compound, number> = {
  soft: 0,
  medium: 0,
  hard: 0,
  intermediate: 0.45,
  wet: 0.8,
}

/** Fraction of grip lost per unit of mismatch with the track. */
const MISMATCH_SLICK = 0.62
const MISMATCH_GROOVED = 0.12

/** Heat generation by compound. Soft tyres work harder than medium. */
const COMPOUND_HEAT: Record<Compound, number> = {
  soft: 1.3,
  medium: 1.0,
  hard: 0.82,
  intermediate: 0.95,
  wet: 0.9,
}

const COMPOUND_LIFE: Record<Compound, number> = {
  soft: 0.55,
  medium: 1.0,
  hard: 1.65,
  intermediate: 1.4,
  wet: 2.4,
}

export const isSlick = (compound: Compound) =>
  compound === "soft" || compound === "medium" || compound === "hard"

/**
 * Available grip as a multiple of the base coefficient: compound, water, pressure
 * against the 22.5 psi reference, temperature against the window, and how much
 * rubber is left.
 */
export function gripFactor(setup: Setup, tireTempC: number, tireWear: number): number {
  const compound = COMPOUND_GRIP[setup.compound] ?? 1

  // How far the tyre is from the track it was built for. Water only really hurts
  // slicks; a grooved tyre on a dry track loses the benefit of its grooves.
  const wetness = clamp(setup.wetness, 0, 1)
  const mismatch = Math.abs(wetness - COMPOUND_WET_OPTIMUM[setup.compound])
  const wet = 1 - mismatch * (isSlick(setup.compound) ? MISMATCH_SLICK : MISMATCH_GROOVED)

  // Under-inflated and the sidewall flexes; over-inflated and the patch shrinks.
  const dp = setup.tirePressure - 22.5
  const pressure = dp > 0 ? 1 - dp * 0.017 : 1 - -dp * 0.028

  const over = Math.max(0, tireTempC - IDEAL_TEMP)
  const cold = Math.max(0, 74 - tireTempC)
  const thermal = 1 - Math.min(0.18, over * 0.004) - Math.min(0.14, cold * 0.008)

  const worn = 1 - 0.22 * clamp(tireWear, 0, 1)

  return MU_BASE * LOAD_SENSITIVITY * compound * wet * pressure * thermal * worn
}

/**
 * Rule 3 through the suspension: stiff supports the aero and holds the line on a
 * smooth apex, soft keeps the tyre planted where the track is bumpy or the corner
 * is slow and mechanical. `bumpiness` belongs to the circuit, not to the driver.
 */
function suspensionFactor(setup: Setup, bumpiness: number): number {
  const stiff = (setup.suspension - 5.5) / 4.5 // -1 .. +1
  return 1 - stiff * (0.028 + 0.115 * bumpiness)
}

/** How much a corner punishes a stiff setup. Tight corners do, sweepers hardly. */
function bumpinessOf(radius: number): number {
  if (radius <= 80) return 0.85
  if (radius <= 110) return 0.5
  if (radius <= 140) return 0.25
  return 0.1
}

/* ------------------------------------------------------------------ */
/* Rule 2 — aero, and the balance between the two wings                 */
/* ------------------------------------------------------------------ */

export interface AeroReadout {
  /** Lift-down coefficient. Downforce = ½·rho·Cl·A·v². */
  cl: number
  cd: number
  /** Share of the downforce made at the front axle. The car wants 0.40. */
  frontShare: number
  /** Straight-line ceiling for this setup, km/h. */
  vMax: number
  /** Downforce in kg at 300 km/h, for the readouts. */
  downforceAt300: number
}

function wingCl(setup: Setup): { front: number; rear: number; cl: number; cd: number } {
  const front = 0.6 + (setup.frontWing / 30) * 0.75
  const rear = 0.9 + (setup.rearWing / 45) * 1.0
  const cl = front + rear + 1.05 // the floor does most of the work

  // Wings cost drag whether they are helping or not, and a rear wing loaded far
  // past the front makes the car unstable, which shows up as extra drag.
  let cd = 0.55 + (setup.frontWing / 30) * 0.3 + (setup.rearWing / 45) * 0.42
  cd += Math.max(0, setup.rearWing / 45 - setup.frontWing / 30) * 0.12

  return { front, rear, cl, cd }
}

export function aeroOf(setup: Setup): AeroReadout {
  const wing = wingCl(setup)
  const car = buildCar(setup)
  return {
    cl: wing.cl,
    cd: wing.cd,
    frontShare: wing.front / (wing.front + wing.rear),
    vMax: Math.round(straightLineCeiling(car, CAR_DRY + FUEL_START) * 3.6),
    downforceAt300: Math.round((car.downK * (300 / 3.6) ** 2) / G),
  }
}

/* ------------------------------------------------------------------ */
/* The car as one resolved state                                        */
/* ------------------------------------------------------------------ */

interface Car {
  setup: Setup
  cl: number
  cd: number
  frontShare: number
  dragK: number // multiply by v² for drag, N
  downK: number // multiply by v² for downforce, N
  balanceLoss: number // grip penalty for an aero balance away from 0.40 front
  brakeLoss: number // decel penalty for a brake balance away from the load transfer
}

const AERO_BALANCE_IDEAL = 0.4

function buildCar(setup: Setup): Car {
  const wing = wingCl(setup)
  const frontShare = wing.front / (wing.front + wing.rear)

  // A stiffer car holds its floor and wings at the ride height they were designed
  // for, so it makes more downforce — and a little more drag with it. A soft car
  // gives that up to keep the tyre planted over bumps, which is what
  // suspensionFactor measures. One slider, two real trade-offs.
  const stiff = (setup.suspension - 5.5) / 4.5
  const platform = 1 + stiff * 0.105
  const cl = wing.cl * platform
  const cd = wing.cd * (1 + Math.max(0, stiff) * 0.04)

  return {
    setup,
    cl,
    cd,
    frontShare,
    dragK: 0.5 * RHO * cd * FRONT_AREA,
    downK: 0.5 * RHO * cl * FRONT_AREA,
    balanceLoss: Math.min(
      0.18,
      Math.max(0, Math.abs(frontShare - AERO_BALANCE_IDEAL) - 0.03) * 1.9,
    ),
    brakeLoss: Math.min(0.25, Math.pow(Math.abs(setup.brakeBalance - 54) / 14, 1.6) * 0.12),
  }
}

const massAt = (fuelKg: number) => CAR_DRY + fuelKg

/**
 * Rule 1 against rule 3: the speed where the power left over meets the drag the
 * same setup makes. From P = ½·rho·Cd·A·v³ + k·m·g·v, solved by three fixed-point
 * steps, which is converged to well under 1 km/h from any start.
 */
function straightLineCeiling(car: Car, mass: number): number {
  let v = Math.cbrt((POWER * 0.92) / car.dragK)
  for (let i = 0; i < 3; i++) {
    const useful = POWER * 0.92 - ROLL_K * mass * G * v
    v = Math.cbrt(Math.max(useful, 1000) / car.dragK)
  }
  return Math.min(v, V_MAX)
}

/* ------------------------------------------------------------------ */
/* Rule 2 — the ceiling on corner speed                                 */
/* ------------------------------------------------------------------ */

/**
 * Highest speed that holds the line at one sample. Downforce depends on speed, so
 * the limit is a quadratic rather than a guess: with a = ½·rho·Cl·A and
 * N = m·g + a·v², the grip limit v²/R ≤ mu·N/m rearranges to
 * v² ≤ mu·g·R / (1 − mu·a·R/m). When the denominator approaches zero the tyres
 * would hold any speed, which is the model saying it has met the straight-line
 * ceiling instead — so the answer is capped by that ceiling.
 */
function cornerLimit(car: Car, sample: TrackSample, mass: number, grip: number): number {
  const ceiling = straightLineCeiling(car, mass)
  const abs = Math.abs(sample.curvature)
  if (abs < 1e-6) return ceiling

  const R = 1 / abs
  const muG = grip * (1 - car.balanceLoss) * suspensionFactor(car.setup, bumpinessOf(R)) * G
  const denom = 1 - (grip * car.downK * R) / mass

  if (denom <= 0.05) return ceiling
  return Math.min(ceiling, Math.sqrt((muG * R) / denom))
}

/* ------------------------------------------------------------------ */
/* Rule 3 — braking and traction, axle by axle                          */
/* ------------------------------------------------------------------ */

/**
 * Axle normal loads under braking: weight, downforce, and the load that shifts
 * forward as the car decelerates. Returning them separately is what lets the
 * brake balance slider matter — the ideal bias follows the load transfer.
 */
function brakeLoads(car: Car, mass: number, v: number): { front: number; rear: number } {
  const weight = mass * G
  const down = car.downK * v * v
  const transfer = 0.24 * weight
  return {
    front: 0.5 * weight + 0.45 * down + transfer,
    rear: 0.5 * weight + 0.55 * down - transfer,
  }
}

/**
 * Deceleration available at speed v. With the bias fixed, whichever axle reaches
 * its grip first sets the limit — so a bias away from the load transfer costs
 * time without needing a separate penalty term.
 */
function brakeDecel(car: Car, mass: number, v: number, grip: number): number {
  const load = brakeLoads(car, mass, v)
  // The bias should track the axle load transfer: heavy braking puts more load
  // on the front, so the bias is measured against the load share, not a fixed
  // split at 40/60. The default of 54 puts the split on the load-transfer point
  // for this car's weight and downforce at speed.
  const loadFrontShare = load.front / (load.front + load.rear)
  const bias = clamp((car.setup.brakeBalance - 40) / 30, 0, 1)
  const frontShare = clamp(loadFrontShare + (bias - 0.4) * 0.1, 0.1, 0.9)
  const rearShare = 1 - frontShare

  const limitFront = (grip * load.front) / frontShare
  const limitRear = (grip * load.rear) / rearShare

  return Math.min(5.2 * G, (Math.min(limitFront, limitRear) / mass) * (1 - car.brakeLoss))
}

/**
 * Longitudinal acceleration available from the rear axle at speed v in gear g:
 * the lesser of what the tyres can put down and what the engine can deliver,
 * minus what drag and rolling resistance take back. Grip includes downforce, so
 * acceleration improves with speed right up to the point where the gear runs out.
 */
function tractionAccel(car: Car, gear: number, v: number, mass: number, grip: number): number {
  const down = car.downK * v * v
  const rearLoad = 0.5 * (mass * G + down) + 0.14 * down + 0.08 * mass * G
  const gripA = Math.min(2.1 * G, (grip * rearLoad) / mass)

  const powerA = (POWER * 0.92) / Math.max(v, 6) / mass
  const gearA = ((POWER * 0.92) / Math.max(GEAR_TOP[gear - 1], 6) / mass) * 1.15

  const dragA = (car.dragK * v * v + ROLL_K * mass * G) / mass

  return Math.max(0, Math.min(gripA, powerA, gearA) - dragA)
}

/* ------------------------------------------------------------------ */
/* Rule 4 — the gearbox                                                 */
/* ------------------------------------------------------------------ */

function gearOf(vMs: number): number {
  for (let g = 0; g < GEAR_TOP.length; g++) {
    if (vMs < GEAR_TOP[g]) return g + 1
  }
  return GEAR_TOP.length
}

/** Each gear spans its own slice of the 10,500 rpm ceiling. */
function rpmOf(vMs: number, gear: number): number {
  const low = gear === 1 ? 0 : GEAR_TOP[gear - 2]
  const high = GEAR_TOP[gear - 1]
  const frac = clamp((vMs - low) / (high - low), 0, 1)
  return Math.round(Math.min(10_500, 4200 + frac * 6300))
}

/* ------------------------------------------------------------------ */
/* Output shapes                                                        */
/* ------------------------------------------------------------------ */

export interface TelemetryFrame {
  /** m from the start/finish line */
  dist: number
  /** km/h */
  speed: number
  rpm: number
  gear: number
  /** 0–100 % */
  throttle: number
  /** 0–100 % */
  brake: number
  /** g, positive accelerating, negative braking */
  accelG: number
  /** g, cornering load */
  latG: number
  /** °C */
  tireTemp: number
  /** % of the tyre used */
  tireWear: number
  /** kg remaining */
  fuel: number
  /** s since crossing the line */
  lapTime: number
  lap: number
  /** Turn number, 0 on a straight */
  turn: number
  curvature: number
}

export interface LapResult {
  lapTime: number
  frames: TelemetryFrame[]
  aero: AeroReadout
  /** km/h */
  maxSpeed: number
  minSpeed: number
  avgSpeed: number
  peakLatG: number
  peakBrakeG: number
  /** km/h, averaged over the corner apexes */
  avgCornerSpeed: number
  /** kg burned over the lap */
  fuelUsed: number
  /** % of the tyre used at the end of the lap */
  tireWearEnd: number
  tireTempAvg: number
  tireTempMax: number
  /** grip this setup has at its own temperature and wear */
  gripBase: number
  /** total downforce in kg at 300 km/h */
  downforce: number
}

export interface LapOptions {
  /** kg of fuel at the start of the lap */
  fuelStart?: number
  /** metres already run on these tyres, for the stint work in Phase 5 */
  tireAge?: number
  /** frames per lap; defaults to one every FRAME_STRIDE samples */
  stride?: number
}

/* ------------------------------------------------------------------ */
/* The lap                                                              */
/* ------------------------------------------------------------------ */

type Track = ReturnType<typeof buildTrack>

export function simulateLap(setup: Setup, opts: LapOptions = {}): LapResult {
  return simulateOnTrack(buildTrack(), setup, opts)
}

/**
 * One flying lap on a track the caller already built, which is what the 3D views
 * need. The lap is solved twice: the first pass finds the temperature the tyres
 * settle at and how much they wear, and the second plans the speed profile
 * against that grip. Without it, temperature and pressure would change the
 * readouts but never the lap time.
 */
export function simulateOnTrack(track: Track, setup: Setup, opts: LapOptions = {}): LapResult {
  const fuelStart = opts.fuelStart ?? FUEL_START
  const tireAge = opts.tireAge ?? 0
  const stride = Math.max(1, opts.stride ?? FRAME_STRIDE)

  let pass = runPass(track, setup, fuelStart, tireAge, stride, IDEAL_TEMP, 0)
  pass = runPass(track, setup, fuelStart, tireAge, stride, pass.tireTempAvg, pass.tireWearEnd / 200)
  return pass
}

/**
 * One full solve. `tempGuess` and `wearGuess` are the grip the speed profile is
 * planned against; the pass reports the temperature and wear it actually
 * produced, so the caller can re-plan against them.
 */
function runPass(
  track: Track,
  setup: Setup,
  fuelStart: number,
  tireAge: number,
  stride: number,
  tempGuess: number,
  wearGuess: number,
): LapResult {
  const car = buildCar(setup)
  const n = track.samples.length
  const ds = track.length / n

  const gripRef = gripFactor(setup, tempGuess, wearGuess)
  const heatMul = COMPOUND_HEAT[setup.compound]
  const tyreMetres = TYRE_METRES * COMPOUND_LIFE[setup.compound]

  /* --- 1. The physical ceiling at every sample ------------------------ */
  const limit = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const s = track.samples[i]
    // Fuel carried around the lap: the mass at this point, not an average.
    const mass = massAt(fuelStart - (s.dist / track.length) * 3)
    limit[i] = cornerLimit(car, s, mass, gripRef)
  }

  /* --- 2. Alternating forward and backward passes --------------------- */
  // Start optimistic, then let each pass take back what the car cannot do:
  // a forward pass removes speed it could not have accelerated to, a backward
  // pass removes speed it could not have braked from. Three rounds is enough
  // for information to travel the lap in both directions.
  const v = Float64Array.from(limit)

  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n
      const gear = gearOf(v[prev])
      const mass = massAt(fuelStart - (track.samples[i].dist / track.length) * 3)
      const accel = tractionAccel(car, gear, v[prev], mass, gripRef)
      const reachable = Math.sqrt(v[prev] * v[prev] + 2 * accel * ds)
      v[i] = Math.min(v[i], reachable)
    }

    for (let i = n - 1; i >= 0; i--) {
      const next = (i + 1) % n
      const mass = massAt(fuelStart - (track.samples[i].dist / track.length) * 3)
      const decel = brakeDecel(car, mass, Math.max(v[next], 10), gripRef)
      const reachable = Math.sqrt(v[next] * v[next] + 2 * decel * ds)
      v[i] = Math.min(v[i], reachable)
    }
  }

  /* --- 3. Drive it, and record what the car was doing ----------------- */
  const frames: TelemetryFrame[] = []

  let fuel = fuelStart
  let wear = tireAge / tyreMetres
  // A set of tyres leaves the pits below its window; pressure warms it up.
  let temp = clamp(70 + (setup.tirePressure - 22.5) * 1.5, 45, 90)

  let elapsed = 0
  let maxSpeed = 0
  let minSpeed = V_MAX
  let peakLatG = 0
  let peakBrakeG = 0
  let tempSum = 0
  let tempMax = 0
  let cornerSpeedSum = 0
  let cornerCount = 0

  for (let i = 0; i < n; i++) {
    const s = track.samples[i]
    const vHere = v[i]
    const vNext = v[(i + 1) % n]
    const mass = massAt(fuel)
    const grip = gripFactor(setup, temp, wear)

    const dt = Math.max(0.002, ds / Math.max(vHere, 5))
    elapsed += dt

    /* Rule 3: land on the speed the profile says, and report how hard that was. */
    const need = (vNext * vNext - vHere * vHere) / (2 * ds)

    let accel: number
    let throttlePct: number
    let brakePct: number

    if (need > 0.02) {
      const available = tractionAccel(car, gearOf(vHere), vHere, mass, grip)
      accel = Math.min(need, available)
      throttlePct = clamp(accel / Math.max(available, 0.4), 0, 1) * 100
      brakePct = 0
    } else if (need < -0.02) {
      const available = brakeDecel(car, mass, vHere, grip)
      accel = -Math.min(-need, available)
      brakePct = clamp(-accel / Math.max(available, 0.4), 0, 1) * 100
      throttlePct = 0
    } else {
      accel = 0
      brakePct = 0
      // Holding a constant speed is a throttle request, not coasting.
      throttlePct = 40
    }

    /* Rule 2 — the cornering load this sample is carrying. */
    const curved = Math.abs(s.curvature) > 1e-6
    const latG = curved ? (vHere * vHere * Math.abs(s.curvature)) / G : 0

    /* Rule 5 — heat from lateral load, throttle and braking, lagged by TEMP_LAG.
       The 1.15 on lateral load covers the small angle a real tyre slides at. */
    const driveG = Math.max(0, accel) / G
    const brakeG = Math.max(0, -accel) / G
    // Tyres do not go cold on a straight: the carcass keeps flexing. That is the
    // only heat term here that does not need the car to be cornering.
    const target =
      AMBIENT +
      TRACK_HEAT +
      (ROLL_HEAT + latG * CORNER_HEAT * 1.15 + driveG * 7 + brakeG * 12) *
        heatMul *
        (1 + Math.max(0, setup.tirePressure - 23) * 0.05) *
        (1 - setup.wetness * 0.3)
    temp += (target - temp) * Math.min(1, dt / TEMP_LAG)
    temp = clamp(temp, AMBIENT - 2, 160)

    /* Rule 6 — wear from load, heat, pressure and compound life. */
    const wearRate =
      ((latG * 0.85 + driveG * 0.7 + brakeG * 0.5) *
        heatMul *
        (1 + Math.max(0, temp - IDEAL_TEMP) * 0.012) *
        (1 + Math.max(0, setup.tirePressure - 23) * 0.1) *
        (1 - setup.wetness * 0.35) *
        Math.max(0.4, 1 - 0.05 * Math.max(0, setup.suspension - 6.5))) /
      tyreMetres
    wear = Math.min(1, wear + wearRate * ds)

    /* Rule 7 — fuel, and the mass it adds back into every equation above. */
    const enginePower = ENGINE_IDLE + POWER * 0.92 * (throttlePct / 100)
    fuel = Math.max(0, fuel - BSFC * enginePower * dt)

    if (vHere > maxSpeed) maxSpeed = vHere
    if (vHere < minSpeed) minSpeed = vHere
    if (latG > peakLatG) peakLatG = latG
    if (brakeG > peakBrakeG) peakBrakeG = brakeG
    if (temp > tempMax) tempMax = temp
    tempSum += temp

    if (curved && s.turn > 0 && Math.abs(s.curvature) > 0.005) {
      cornerSpeedSum += vHere
      cornerCount++
    }

    if (i % stride === 0) {
      const gear = gearOf(vHere)
      frames.push({
        dist: s.dist,
        speed: round1(vHere * 3.6),
        rpm: rpmOf(vHere, gear),
        gear,
        throttle: Math.round(throttlePct),
        brake: Math.round(brakePct),
        accelG: round2(accel / G),
        latG: round2(latG),
        tireTemp: round1(temp),
        tireWear: round1(wear * 100),
        fuel: round1(fuel),
        lapTime: round2(elapsed),
        lap: 1,
        turn: s.turn,
        curvature: s.curvature,
      })
    }
  }

  return {
    lapTime: round2(elapsed),
    frames,
    aero: aeroOf(setup),
    maxSpeed: Math.round(maxSpeed * 3.6),
    minSpeed: Math.round(minSpeed * 3.6),
    avgSpeed: Math.round((track.length / elapsed) * 3.6),
    peakLatG: round2(peakLatG),
    peakBrakeG: round2(peakBrakeG),
    avgCornerSpeed: cornerCount ? Math.round((cornerSpeedSum / cornerCount) * 3.6) : 0,
    fuelUsed: round1(fuelStart - fuel),
    tireWearEnd: round1(wear * 100),
    tireTempAvg: round1(tempSum / n),
    tireTempMax: round1(tempMax),
    gripBase: round2(gripRef),
    downforce: Math.round((car.downK * (300 / 3.6) ** 2) / G),
  }
}

/* ------------------------------------------------------------------ */
/* Predicted lap time and delta against the baseline                    */
/* ------------------------------------------------------------------ */

/**
 * What the setup panel shows live. The delta is a real second solve rather than
 * a fudge factor — one extra lap takes a few milliseconds, and it means the
 * prediction can never drift out of step with the numbers on the car.
 */
export function predictLap(
  setup: Setup,
  baseline: Setup,
  track: Track = buildTrack(),
): { lapTime: number; delta: number; result: LapResult; baselineTime: number } {
  const result = simulateOnTrack(track, setup)
  const baselineTime = sameSetup(setup, baseline)
    ? result.lapTime
    : simulateOnTrack(track, baseline).lapTime
  return { lapTime: result.lapTime, delta: round2(result.lapTime - baselineTime), result, baselineTime }
}

function sameSetup(a: Setup, b: Setup): boolean {
  return (
    a.frontWing === b.frontWing &&
    a.rearWing === b.rearWing &&
    a.suspension === b.suspension &&
    a.brakeBalance === b.brakeBalance &&
    a.tirePressure === b.tirePressure &&
    a.compound === b.compound &&
    a.wetness === b.wetness
  )
}
