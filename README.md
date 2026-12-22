# F1Lab — Race Engineering Simulator

A browser-based, educational Formula 1 race engineering simulator. Configure a car, watch it lap a fictional circuit with live telemetry, analyze aerodynamics in a virtual wind tunnel, plan race strategies, and explore a fully procedural 3D car — all driven by a custom physics engine running in the browser.

**Status: Phase 6 complete** — All features live: physics, telemetry, setup explanations, wind tunnel, strategy optimizer, guided demo, and showcase.

---

## Quick Start

```bash
# Clone the repository
git clone <your-repo-url>
cd f1lab

# Install dependencies
npm install

# Start development server
npm run dev
```

Open the URL printed in the terminal (typically `http://localhost:5173`).

---

## Live Demo

Once deployed to Vercel, the app will be available at:
`https://f1lab.vercel.app` (or your custom domain)

---

## Features

| View | Description |
|------|-------------|
| **Showcase** | Full-screen procedural F1 car — auto-rotates, click parts for details, toggle specifications panel. Built entirely from Three.js primitives. |
| **Garage** | Interactive 3D car explorer. Click any component to see what it does and how it affects the physics. Real-time setup changes. |
| **Circuit** | Live lap telemetry on the Apex Park Circuit (2.3 km, 9 turns). Real-time speed, throttle/brake, and tyre temperature charts at ~10 Hz. Playback controls: 1× / 2× / 4× / pause. |
| **Wind Tunnel** | Aerodynamics visualization with streamlines or smoke mode. Drag (red) and downforce (teal) vectors scale with wind speed. Readouts: Cl, Cd, aero balance, theoretical vMax. |
| **Strategy** | Race planner with three preset strategies (1-stop, 2-stop, aggressive) plus an optimizer. Stint breakdown, lap-by-lap gap chart, finishing times — all from the same physics model. |
| **Setup Panel** (always visible) | 6 sliders + tyre compound selector. Each control has a live plain-English explanation that updates with physics outputs. Predicted lap time and delta vs baseline shown at top. |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | React 19.3 + TypeScript 7.1 |
| Build Tool | Vite 8.4 (static output, SPA) |
| 3D Rendering | Three.js 0.188 + @react-three/fiber 9.8 + @react-three/drei 10.7 |
| Charts | Recharts 3.11 |
| Linting | oxlint |
| Deployment | Vercel (SPA rewrite rules) |

---

## Project Structure

```
f1lab/
├── public/
│   └── favicon.svg
├── src/
│   ├── App.tsx                 # App shell: header, tabs, three-panel workspace, guided demo
│   ├── app.css                 # Layout styles for the shell
│   ├── index.css               # Theme tokens + shared panel/control styles
│   ├── main.tsx                # React entry point
│   │
│   ├── state/
│   │   └── setup.ts            # Car setup state (single source of truth), defaults, live explanations
│   │
│   ├── physics/
│   │   ├── sim.ts              # Custom 7-rule physics engine (aero, tyres, fuel, suspension, braking, gearbox)
│   │   └── useSimulation.ts    # React hook running simulation loop at ~10 Hz
│   │
│   ├── three/
│   │   ├── CarModel.tsx        # Procedural F1 car from primitives (pickable parts, livery, compound colours)
│   │   ├── parts.ts            # Part definitions with teaching text + sim mappings
│   │   ├── track.ts            # Apex Park Circuit geometry (mathematical, no mesh assets)
│   │   └── SceneStage.tsx      # Shared 3D lighting, shadows, ground plane
│   │
│   ├── views/
│   │   ├── GarageView.tsx      # 3D car explorer with part picking
│   │   ├── CircuitView.tsx     # Live lap with car on track + telemetry strip
│   │   ├── WindTunnelView.tsx  # Aero visualization (streamlines/smoke + vectors)
│   │   ├── StrategyView.tsx    # Race strategy optimizer + preset comparison
│   │   └── ShowcaseView.tsx    # Full-screen car display with auto-rotation & specs
│   │
│   ├── panels/
│   │   ├── SetupPanel.tsx      # 6 sliders + compound, live physics explanations
│   │   ├── TelemetryPanel.tsx  # Real-time readouts (speed, RPM, gear, temps, G-forces)
│   │   └── PlaybackBar.tsx     # Lap playback controls (play/pause, speed, scrubber)
│   │
│   └── charts/
│       ├── SpeedChart.tsx      # Speed trace with sector markers
│       ├── PedalChart.tsx      # Throttle / brake overlay
│       ├── TyreChart.tsx       # Tyre temp & wear per corner
│       └── TelemetryStrip.tsx  # Composite strip: speed + pedals + tyres
│
├── index.html                  # HTML entry, title, viewport
├── vercel.json                 # SPA rewrite rules for Vercel
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
└── ROADMAP.md                  # Project roadmap
```

---

## Architecture Overview

### Single Source of Truth: The Setup State
The car setup (`src/state/setup.ts`) is the single source of truth. The same six sliders + compound drive:
- The 3D car model (visual wing angles, suspension height, tyre colours)
- The physics engine (aero maps, tyre grip, braking, gearing)
- The wind tunnel (Cl, Cd, balance, vMax)
- The strategy optimizer (stint pace, degradation, pit loss)

### Physics Engine (`src/physics/sim.ts`)
A simplified teaching model with **7 rules** solved in two passes per tick:

1. **Aero** — Cl/Cd from wing angles + ride height + DRS state
2. **Tyres** — Pacejka-style grip vs slip angle/ratio; temperature & wear model per compound
3. **Suspension** — Ride height from downforce + spring rates + damping
4. **Braking** — Brake bias, carbon-carbon fade, lockup detection
5. **Fuel** — Mass loss per lap, CoG shift, lap-time delta
6. **Gearbox** — 8-speed ratios, shift logic, rev limiter
7. **Lap Integration** — Euler integration around track segments → sector times → lap time

The simulation runs **outside React** at ~10 Hz and pushes telemetry frames into a ring buffer. React reads the latest frame for UI — no re-renders per tick.

### 3D Car — 100% Procedural
Every surface in `CarModel.tsx` is generated from Three.js primitives (BoxGeometry, CylinderGeometry, TorusGeometry, LatheGeometry). No external GLTF/GLB/STL assets. This keeps the bundle small (~500 KB gzipped) and works offline.

### Track — Mathematical Geometry
`track.ts` defines Apex Park Circuit as parametric curves (straights, constant-radius arcs, clothoid transitions). The same math drives:
- The 3D track mesh
- The physics sector segmentation
- The telemetry strip sector markers

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Type-check (tsc) + production build to `dist/` |
| `npm run preview` | Serve production build locally for verification |
| `npm run lint` | Run oxlint on source files |

---

## Theme & Design System

- **Dark-first** theme via CSS custom properties (`src/index.css`)
- **Categorical palette** (validated for color-blind safety): Teal, Amber, Rose, Cyan, Violet, Lime
- **Sequential ramps** for magnitude (speed, temp, pressure)
- **Diverging pair** for aero balance (front vs rear bias)
- **Status tokens** for good/warning/critical (never reused for series identity)

All charts follow the [dataviz method](https://github.com/anthropics/claude-code/tree/main/skills/dataviz): form → color job → validator → mark specs → hover layer → accessibility pass.

---

## Deployment to Vercel

### Prerequisites
- GitHub account
- Vercel account (free tier works)

### Option 1: Vercel Dashboard (Recommended)

1. Push this repository to GitHub (see "Push to GitHub" below)
2. Go to [vercel.com/new](https://vercel.com/new)
3. Import your GitHub repository
4. Vercel auto-detects Vite — settings should be:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
5. Click **Deploy**

### Option 2: Vercel CLI

```bash
# Install Vercel CLI globally
npm i -g vercel

# Login
vercel login

# Deploy from project root
vercel

# For production deploy
vercel --prod
```

### SPA Routing
The `vercel.json` in this repo handles client-side routing:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

This ensures deep links (e.g., `/#circuit`) work after refresh.

---

## Push to GitHub

```bash
# Initialize git (if not already)
git init

# Add all files
git add .

# Commit (note: no Co-Authored-By trailer per project policy)
git commit -m "F1Lab: Race Engineering Simulator — Phase 6 complete

- Procedural F1 car (Three.js primitives, no external models)
- Custom 7-rule physics engine (aero, tyres, fuel, suspension, brakes, gears)
- 5 views: Showcase, Garage, Circuit, Wind Tunnel, Strategy
- Guided 6-step demo tour
- Live telemetry charts at ~10 Hz (Recharts)
- Strategy optimizer with 5×5 grid search + refinement
- Vercel-ready SPA build"

# Add remote (replace with your repo URL)
git remote add origin https://github.com/<your-username>/f1lab.git

# Push
git push -u origin main
```

> **Important**: Per project policy, commits do **not** include the `Co-Authored-By: Claude Code` trailer.

---

## Local Production Verification

Before deploying, verify the production build works:

```bash
npm run build
npm run preview
```

Open the preview URL (typically `http://localhost:4173`) and confirm:
- All 5 views load (Showcase, Garage, Circuit, Wind Tunnel, Strategy)
- 3D car renders correctly (not black/dark)
- Sliders update physics explanations in real time
- Circuit playback works (play, 1×/2×/4×, scrubber)
- Wind tunnel streamlines animate
- Strategy optimizer produces results
- Guided demo steps through all views

---

## Known Limitations & Disclaimers

- **All data is simulated** by a simplified teaching model — not real F1 telemetry
- Team, car, and track (Apex Park Circuit) are fictional
- Physics is a 7-rule abstraction, not a full vehicle dynamics model
- 3D views use self-contained procedural lighting — no HDRI environment maps fetched from CDN
- Works offline after initial load (no external asset dependencies)

---

## Roadmap

See `ROADMAP.md` for planned phases beyond Phase 6.

---

## License

MIT — free to use, modify, and distribute.