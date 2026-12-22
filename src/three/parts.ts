/**
 * The car parts the Garage view lets you click, and what each one does.
 *
 * "what" is the plain-English teaching text. "sim" is how that part shows up
 * in the simulation — the physics model in Phase 2 keys off exactly these.
 */

export type PartId =
  | "nose"
  | "frontWing"
  | "floor"
  | "diffuser"
  | "sidepods"
  | "rearWing"
  | "halo"
  | "powerUnit"
  | "suspension"
  | "brakes"
  | "tires"

export interface PartInfo {
  name: string
  what: string
  sim: string
}

export const PART_INFO: Record<PartId, PartInfo> = {
  nose: {
    name: "Nose",
    what: "The nose is the first thing the air meets. Its shape decides how much clean air reaches the floor and the front wing, and it has to absorb a frontal impact without piercing the cockpit.",
    sim: "Sets how much front downforce the wing can actually generate.",
  },
  frontWing: {
    name: "Front wing",
    what: "The front wing turns the airflow upward and out around the front tires, and presses the nose down so the front tires grip. It has several elements, each working at a slightly different angle.",
    sim: "Front wing angle — more angle gives more front downforce and more drag.",
  },
  floor: {
    name: "Floor",
    what: "On a modern car most downforce comes from the floor, not the wings. Air speeds up as it is squeezed under the narrow car, and fast air has low pressure, which pulls the car toward the ground.",
    sim: "The base downforce the car makes at any speed.",
  },
  diffuser: {
    name: "Diffuser",
    what: "The diffuser is the upswept rear edge of the floor. Opening the airflow out gives it room to slow down and regain pressure, which sucks more fast air underneath and adds downforce.",
    sim: "Adds downforce that grows with the square of speed.",
  },
  sidepods: {
    name: "Sidepods",
    what: "Sidepods hold the radiators that cool the engine, and their shape steers air toward the rear of the car. A tight pod is better for the airflow but has less room to cool.",
    sim: "Trades cooling against aero balance — affects how the rear behaves under load.",
  },
  rearWing: {
    name: "Rear wing",
    what: "The rear wing pushes the back of the car into the road and is the main source of drag. Raising it moves the aero balance rearward, which steadies the car through fast corners but slows it on the straights.",
    sim: "Rear wing angle — the clearest downforce-versus-drag trade in the app.",
  },
  halo: {
    name: "Halo",
    what: "The halo is a titanium ring over the cockpit. It deflects debris and other cars away from the driver's head. It costs a little drag and weight for a large safety gain.",
    sim: "A fixed weight and drag penalty that every setup pays.",
  },
  powerUnit: {
    name: "Engine cover",
    what: "The cover houses the power unit, and the intake above the driver's head feeds it air. Its shaping also guides air cleanly to the rear wing.",
    sim: "Delivers the straight-line speed the aero and tires then have to live with.",
  },
  suspension: {
    name: "Suspension",
    what: "The suspension keeps the tires flat on the road. Springs and anti-roll bars control how the car rolls in a corner, pitches under braking and squats on acceleration — which decides how much of the tire is actually working.",
    sim: "Suspension stiffness — stiff on smooth track, soft over bumps, and it shifts grip between front and rear.",
  },
  brakes: {
    name: "Brakes",
    what: "Brakes turn speed into heat, and the heat is what actually slows the car. Balance matters more than strength: how hard the front brakes work compared with the rear decides whether the car turns in or the tires lock.",
    sim: "Brake balance — too much at the front locks the front tires into a corner.",
  },
  tires: {
    name: "Tires",
    what: "Tires are the only thing connecting the car to the track. Softer compound means more grip but faster wear, and every compound works best inside a narrow temperature window — too cold or too hot and grip falls off.",
    sim: "Tire compound and pressure — grip, wear and operating temperature.",
  },
}

/** Order used for the clickable part list in the Garage inspector. */
export const PART_ORDER: PartId[] = [
  "frontWing",
  "nose",
  "floor",
  "diffuser",
  "sidepods",
  "rearWing",
  "halo",
  "powerUnit",
  "suspension",
  "brakes",
  "tires",
]
