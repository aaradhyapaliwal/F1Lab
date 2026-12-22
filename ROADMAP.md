# F1Lab Roadmap

Built in the order the build guide recommends — the car and track, then
physics and telemetry, then the setup panel, wind tunnel, strategy and guided
demo. Each phase is tested before the next begins.

## Phase 0 — Scaffold ✅ DONE
- [x] Vite + React + TypeScript project
- [x] Three.js, React Three Fiber, Drei, Recharts installed
- [x] Dark charcoal + red-accent theme
- [x] Three-panel workspace: setup left, stage center, telemetry right
- [x] Four view tabs (Garage, Circuit, Wind Tunnel, Strategy)
- [x] Setup panel: 6 sliders + tire compound + reset
- [x] Garage: WebGL 2 smoke test (orbit/zoom, wing angles wired in)
- [x] `npm run build` passes

## Phase 1 — Car and track ✅ DONE
- [x] Original 3D car geometry (code, no downloaded models): nose, front wing,
      rear wing, floor, sidepods, suspension, brakes, tires
- [x] Clickable parts with plain-English explanations
- [x] Fictional track geometry (Apex Park Circuit, 2.3 km, 9 turns)

## Phase 2 — Physics and telemetry ✅ DONE
- [x] One shared simplified physics model (the 7 simulation rules)
- [x] Lap loop: brake for corners, accelerate straights, 1x/2x/4x, pause, restart
- [x] Telemetry: speed, RPM, gear, throttle/brake, tire temp/wear, fuel, lap time
- [x] Live Recharts graphs (~10 Hz)
- [x] Predicted lap time + delta vs baseline in the setup panel

## Phase 3 — Setup panel (finish) ✅ DONE
- [x] Plain-English effect explanations wired to live values

## Phase 4 — Wind tunnel ✅ DONE
- [x] Airflow particles, wind speed, streamline/smoke, force arrows, cameras
- [x] Downforce / drag / aero balance readouts

## Phase 5 — Strategy ✅ DONE
- [x] 3 strategies, 5 compounds, pit stops, weather, race distance
- [x] Finishing times, fastest plan, lap-by-lap gap graph, 1/2-stop optimizer

## Phase 6 — Guided demo + polish ✅ DONE
- [x] Guided demo button (6-step tour including Showcase)
- [x] Production build + local preview verified
- [x] Vercel deployment ready (vercel.json configured)
- [x] Showcase view added (full-screen procedural car)
- [x] Global rename: ApexLab → F1Lab
- [x] Comprehensive README with architecture, cloning, deployment