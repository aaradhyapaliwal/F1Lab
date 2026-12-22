import { useMemo } from "react"
import * as THREE from "three"
import { PART_INFO, type PartId } from "./parts"
import type { Setup } from "../state/setup"

/** Fictional team livery — graphite body, red accents, teal trim. */
const LIVERY = {
  body: "#23272f",
  carbon: "#2c313a",
  accent: "#e10600",
  trim: "#28c8b4",
  tyre: "#0c0e11",
  rim: "#7a848f",
}

const deg = (d: number) => (d * Math.PI) / 180

/**
 * A single-seater built entirely from primitives: monocoque, nose, front and
 * rear wing, floor and diffuser, sidepods, engine cover, halo, suspension,
 * brakes and tires. No downloaded models anywhere in the project.
 *
 * Roughly true-to-scale: 5.6 m long, 2.0 m wide, 3.7 m wheelbase, 0.34 m
 * front tires and 0.35 m rear tires. Each logical part is a pickable group,
 * tagged with its PartId so the Garage can explain it.
 *
 * The car nose points along +X.
 */

export interface CarModelProps {
  setup: Setup
  selected?: PartId | null
  onPick?: (part: PartId) => void
}

const WHEELS = [
  { name: "FL", x: 1.85, z: -0.86, r: 0.34, width: 0.36 },
  { name: "FR", x: 1.85, z: 0.86, r: 0.34, width: 0.36 },
  { name: "RL", x: -1.85, z: -0.92, r: 0.35, width: 0.4 },
  { name: "RR", x: -1.85, z: 0.92, r: 0.35, width: 0.4 },
] as const

const COMPOUND_COLOR: Record<Setup["compound"], string> = {
  soft: "#e10600",
  medium: "#f2c230",
  hard: "#e9edf1",
  intermediate: "#2f9e44",
  wet: "#1b6fd1",
}

export function CarModel({ setup, selected = null, onPick }: CarModelProps) {
  const geo = useMemo(() => buildGeometry(), [])
  return <CarBody setup={setup} geo={geo} selected={selected} onPick={onPick} />
}

/* ---------------------------------------------------------------- */
/* Main body                                                         */
/* ---------------------------------------------------------------- */

interface InternalProps {
  setup: Setup
  geo: ReturnType<typeof buildGeometry>
  selected: PartId | null
  onPick?: (part: PartId) => void
}

function CarBody({ setup, geo, selected, onPick }: InternalProps) {
  const bodyMat = { color: LIVERY.body, metalness: 0.55, roughness: 0.38 }

  /** Click handler that tags the hit with the part id it belongs to. */
  const pick = (part: PartId) =>
    onPick
      ? {
          onClick: (e: { stopPropagation: () => void }) => {
            e.stopPropagation()
            onPick(part)
          },
        }
      : {}

  const glow = (part: PartId) => ({
    emissive: selected === part ? LIVERY.accent : "#000000",
    emissiveIntensity: selected === part ? 0.5 : 0,
  })

  return (
    <group>
      {/* ---------- Floor: the main downforce producer ---------- */}
      <mesh position={[0.15, 0.09, 0]} castShadow receiveShadow {...pick("floor")}>
        <boxGeometry args={[4.2, 0.055, 1.3]} />
        <meshStandardMaterial color="#20242b" metalness={0.4} roughness={0.55} {...glow("floor")} />
      </mesh>

      {/* ---------- Diffuser: upswept rear edge of the floor ---------- */}
      <mesh position={[-2.15, 0.22, 0]} rotation={[0, 0, deg(14)]} castShadow {...pick("diffuser")}>
        <boxGeometry args={[0.95, 0.05, 1.26]} />
        <meshStandardMaterial color={LIVERY.carbon} metalness={0.4} roughness={0.55} {...glow("diffuser")} />
      </mesh>
      {[-0.45, -0.15, 0.15, 0.45].map((z) => (
        <mesh key={z} position={[-2.1, 0.3, z]} rotation={[0, 0, deg(14)]} {...pick("diffuser")}>
          <boxGeometry args={[0.85, 0.18, 0.025]} />
          <meshStandardMaterial color={LIVERY.carbon} metalness={0.4} roughness={0.55} {...glow("diffuser")} />
        </mesh>
      ))}

      {/* ---------- Monocoque ---------- */}
      <mesh position={[-0.1, 0.55, 0]} castShadow {...pick("nose")}>
        <primitive object={geo.monocoque} attach="geometry" />
        <meshStandardMaterial {...bodyMat} {...glow("nose")} />
      </mesh>
      {/* Nose cone — cone points along +Y by default, rotate it to +X */}
      <mesh
        position={[2.35, 0.45, 0]}
        rotation={[0, 0, -Math.PI / 2]}
        castShadow
        {...pick("nose")}
      >
        <primitive object={geo.nose} attach="geometry" />
        <meshStandardMaterial {...bodyMat} {...glow("nose")} />
      </mesh>
      {/* livery stripe on the nose */}
      <mesh position={[2.1, 0.52, 0]}>
        <boxGeometry args={[0.85, 0.02, 0.16]} />
        <meshStandardMaterial color={LIVERY.accent} metalness={0.3} roughness={0.5} />
      </mesh>

      {/* ---------- Halo ---------- */}
      <mesh position={[0.45, 0.98, 0]} castShadow {...pick("halo")}>
        <torusGeometry args={[0.44, 0.045, 12, 28, Math.PI]} />
        <meshStandardMaterial color="#3d434c" metalness={0.7} roughness={0.3} {...glow("halo")} />
      </mesh>
      <mesh position={[0.92, 0.85, 0]} castShadow {...pick("halo")}>
        <boxGeometry args={[0.28, 0.14, 0.1]} />
        <meshStandardMaterial color="#3d434c" metalness={0.7} roughness={0.3} {...glow("halo")} />
      </mesh>

      {/* ---------- Engine cover / power unit ---------- */}
      <mesh position={[-1.4, 0.76, 0]} castShadow {...pick("powerUnit")}>
        <primitive object={geo.engineCover} attach="geometry" />
        <meshStandardMaterial {...bodyMat} color="#262b34" {...glow("powerUnit")} />
      </mesh>
      <mesh position={[-0.18, 1.06, 0]} castShadow {...pick("powerUnit")}>
        <boxGeometry args={[0.34, 0.26, 0.3]} />
        <meshStandardMaterial color="#1a1e24" metalness={0.4} roughness={0.5} {...glow("powerUnit")} />
      </mesh>

      {/* ---------- Sidepods ---------- */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[-0.5, 0.46, side * 0.78]} castShadow {...pick("sidepods")}>
          <primitive object={geo.sidepod} attach="geometry" />
          <meshStandardMaterial {...bodyMat} color="#20242c" {...glow("sidepods")} />
        </mesh>
      ))}
      {/* radiator inlets */}
      {[-1, 1].map((side) => (
        <mesh key={`in${side}`} position={[0.56, 0.56, side * 0.8]}>
          <boxGeometry args={[0.05, 0.24, 0.34]} />
          <meshStandardMaterial color="#0d1013" metalness={0.2} roughness={0.8} />
        </mesh>
      ))}
      {/* teal trim line */}
      {[-1, 1].map((side) => (
        <mesh key={`trim${side}`} position={[-0.55, 0.6, side * 1.0]}>
          <boxGeometry args={[1.7, 0.03, 0.02]} />
          <meshStandardMaterial color={LIVERY.trim} metalness={0.3} roughness={0.4} />
        </mesh>
      ))}

      {/* ---------- Front wing (angle comes straight from the setup) ---------- */}
      <group position={[2.78, 0.17, 0]} rotation={[0, 0, deg(setup.frontWing)]} {...pick("frontWing")}>
        <mesh castShadow {...pick("frontWing")}>
          <boxGeometry args={[0.62, 0.035, 1.7]} />
          <meshStandardMaterial color="#1f242b" metalness={0.4} roughness={0.55} {...glow("frontWing")} />
        </mesh>
        <mesh position={[0.24, 0.08, 0]} rotation={[0, 0, deg(6)]} {...pick("frontWing")}>
          <boxGeometry args={[0.42, 0.028, 1.62]} />
          <meshStandardMaterial color={LIVERY.carbon} metalness={0.4} roughness={0.55} {...glow("frontWing")} />
        </mesh>
        <mesh position={[0.42, 0.14, 0]} rotation={[0, 0, deg(12)]} {...pick("frontWing")}
        >
          <boxGeometry args={[0.3, 0.024, 1.5]} />
          <meshStandardMaterial color={LIVERY.carbon} metalness={0.4} roughness={0.55} {...glow("frontWing")} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[-0.05, -0.03, side * 0.87]} castShadow {...pick("frontWing")}>
            <boxGeometry args={[0.62, 0.3, 0.03]} />
            <meshStandardMaterial color={LIVERY.accent} metalness={0.35} roughness={0.5} {...glow("frontWing")} />
          </mesh>
        ))}
      </group>

      {/* ---------- Rear wing ---------- */}
      <group position={[-2.62, 1.0, 0]} rotation={[0, 0, -deg(setup.rearWing)]} {...pick("rearWing")}>
        <mesh castShadow {...pick("rearWing")}>
          <boxGeometry args={[0.5, 0.035, 1.35]} />
          <meshStandardMaterial color="#1f242b" metalness={0.4} roughness={0.55} {...glow("rearWing")} />
        </mesh>
        <mesh position={[0.2, 0.12, 0]} rotation={[0, 0, deg(8)]} {...pick("rearWing")}>
          <boxGeometry args={[0.34, 0.028, 1.3]} />
          <meshStandardMaterial color={LIVERY.carbon} metalness={0.4} roughness={0.55} {...glow("rearWing")} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[-0.02, -0.06, side * 0.7]} castShadow {...pick("rearWing")}>
            <boxGeometry args={[0.66, 0.34, 0.03]} />
            <meshStandardMaterial color={LIVERY.accent} metalness={0.35} roughness={0.5} {...glow("rearWing")} />
          </mesh>
        ))}
        {[-1, 1].map((side) => (
          <mesh key={`pylon${side}`} position={[-0.14, -0.45, side * 0.3]}>
            <boxGeometry args={[0.06, 0.8, 0.05]} />
            <meshStandardMaterial color="#343a43" metalness={0.5} roughness={0.45} />
          </mesh>
        ))}
      </group>

      {/* ---------- Suspension ---------- */}
      <Suspension setup={setup} active={selected === "suspension"} onPick={onPick} />

      {/* ---------- Brakes ---------- */}
      {WHEELS.map((w) => (
        <mesh
          key={`brake-${w.name}`}
          position={[w.x, w.r + 0.02, w.z * 0.8]}
          rotation={[Math.PI / 2, 0, 0]}
          {...pick("brakes")}
        >
          <cylinderGeometry args={[w.r * 0.72, w.r * 0.72, 0.05, 24]} />
          <meshStandardMaterial
            color="#8d939b"
            metalness={0.9}
            roughness={0.35}
            {...glow("brakes")}
          />
        </mesh>
      ))}

      {/* ---------- Tires ---------- */}
      {WHEELS.map((w) => (
        <Wheel key={w.name} wheel={w} compound={setup.compound} active={selected === "tires"} onPick={onPick} />
      ))}
    </group>
  )
}

/* ---------------------------------------------------------------- */
/* Sub-assemblies                                                    */
/* ---------------------------------------------------------------- */

function Wheel({
  wheel,
  compound,
  active,
  onPick,
}: {
  wheel: (typeof WHEELS)[number]
  compound: Setup["compound"]
  active: boolean
  onPick?: (part: PartId) => void
}) {
  const band = COMPOUND_COLOR[compound] ?? "#f2c230"
  const pickProps = onPick
    ? {
        onClick: (e: { stopPropagation: () => void }) => {
          e.stopPropagation()
          onPick("tires")
        },
      }
    : {}
  const outer = wheel.z > 0 ? wheel.width / 2 : -wheel.width / 2

  return (
    <group position={[wheel.x, wheel.r + 0.02, wheel.z]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow {...pickProps}>
        <cylinderGeometry args={[wheel.r, wheel.r, wheel.width, 32]} />
        <meshStandardMaterial
          color={LIVERY.tyre}
          roughness={0.95}
          metalness={0.05}
          emissive={active ? band : "#000000"}
          emissiveIntensity={active ? 0.3 : 0}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} {...pickProps}>
        <cylinderGeometry args={[wheel.r * 0.58, wheel.r * 0.58, wheel.width * 1.02, 20]} />
        <meshStandardMaterial color={LIVERY.rim} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, outer]} rotation={[0, 0, 0]}>
        <torusGeometry args={[wheel.r * 0.75, 0.028, 8, 32]} />
        <meshStandardMaterial color={band} roughness={0.7} />
      </mesh>
    </group>
  )
}

function Suspension({
  setup,
  active,
  onPick,
}: {
  setup: Setup
  active: boolean
  onPick?: (part: PartId) => void
}) {
  const pickProps = onPick
    ? {
        onClick: (e: { stopPropagation: () => void }) => {
          e.stopPropagation()
          onPick("suspension")
        },
      }
    : {}
  const emissive = active ? "#e10600" : "#000000"
  const intensity = active ? 0.4 : 0
  // Stiffer setup visibly thickens the springs and anti-roll bars.
  const springR = 0.035 + setup.suspension * 0.008
  const barR = 0.025 + setup.suspension * 0.004

  return (
    <>
      {WHEELS.map((w) => (
        <group key={`sus-${w.name}`}>
          <mesh position={[w.x * 0.78, w.r + 0.28, w.z * 0.5]} castShadow {...pickProps}>
            <boxGeometry args={[Math.abs(w.x) * 0.42, 0.045, 0.045]} />
            <meshStandardMaterial color="#4b525c" metalness={0.7} roughness={0.35} emissive={emissive} emissiveIntensity={intensity} />
          </mesh>
          <mesh position={[w.x * 0.78, w.r - 0.02, w.z * 0.52]} castShadow {...pickProps}>
            <boxGeometry args={[Math.abs(w.x) * 0.42, 0.04, 0.04]} />
            <meshStandardMaterial color="#4b525c" metalness={0.7} roughness={0.35} emissive={emissive} emissiveIntensity={intensity} />
          </mesh>
          <mesh
            position={[w.x * 0.7, w.r + 0.12, w.z * 0.34]}
            rotation={[0, 0, w.z > 0 ? -0.35 : 0.35]}
            castShadow
            {...pickProps}
          >
            <boxGeometry args={[Math.abs(w.x) * 0.34, 0.035, 0.035]} />
            <meshStandardMaterial color="#5a6169" metalness={0.7} roughness={0.35} emissive={emissive} emissiveIntensity={intensity} />
          </mesh>
          <mesh position={[w.x, w.r + 0.02, w.z * 0.85]} castShadow {...pickProps}>
            <boxGeometry args={[0.12, 0.4, 0.08]} />
            <meshStandardMaterial color="#3b424b" metalness={0.6} roughness={0.4} emissive={emissive} emissiveIntensity={intensity} />
          </mesh>
          <mesh position={[w.x * 0.6, w.r + 0.34, w.z * 0.45]}>
            <cylinderGeometry args={[springR, springR, 0.28, 10]} />
            <meshStandardMaterial color={active ? "#e10600" : "#7d848d"} metalness={0.7} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {[1.35, -1.35].map((x) => (
        <mesh key={`arb-${x}`} position={[x, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[barR, barR, 1.1, 12]} />
          <meshStandardMaterial color="#5f6670" metalness={0.8} roughness={0.3} emissive={emissive} emissiveIntensity={intensity} />
        </mesh>
      ))}
    </>
  )
}

/* ---------------------------------------------------------------- */

function buildGeometry() {
  const monocoque = new THREE.BoxGeometry(3.6, 0.8, 0.95)
  const nose = new THREE.ConeGeometry(0.34, 1.4, 16)
  const engineCover = new THREE.BoxGeometry(2.1, 0.7, 0.66)
  const sidepod = new THREE.BoxGeometry(2.0, 0.55, 0.46)
  return { monocoque, nose, engineCover, sidepod }
}

export { PART_INFO }
