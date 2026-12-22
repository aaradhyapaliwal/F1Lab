import { Grid } from "@react-three/drei"

/**
 * Lighting and ground shared by every 3D view.
 *
 * Deliberately self-contained: no `Environment preset=...`, which would fetch
 * an HDR map from a CDN at runtime. Hand-placed lights keep the views working
 * offline and keep the bundle small.
 */

interface SceneStageProps {
  /** Show the measurement grid under the car. */
  grid?: boolean
  /** How far the grid reaches, passed to drei's fadeDistance. */
  gridFade?: number
  /** Distance range of the haze. Garage scale is 26-90; a circuit view needs
   *  far more, or `false` to switch it off entirely. */
  fog?: [near: number, far: number] | false
  /** Half-width of the key light's shadow frustum. Only worth widening for a
   *  scene that is actually meant to have cast shadows. */
  shadowSpan?: number
  /** Height of the key light above the scene. */
  lightHeight?: number
}

export function SceneStage({
  grid = true,
  gridFade = 30,
  fog = [26, 90],
  shadowSpan = 9,
  lightHeight = 9,
}: SceneStageProps) {
  return (
    <>
      <color attach="background" args={["#121417"]} />
      {fog ? <fog attach="fog" args={["#121417", fog[0], fog[1]]} /> : null}

      {/* Broad sky/ground wash so underside surfaces are not black. */}
      <hemisphereLight args={["#c8d4e0", "#1a1d22", 1.75]} />
      {/* Key light, high front-left. */}
      <directionalLight
        position={[7, lightHeight, 5]}
        intensity={2.9}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-shadowSpan}
        shadow-camera-right={shadowSpan}
        shadow-camera-top={shadowSpan}
        shadow-camera-bottom={-shadowSpan}
        shadow-bias={-0.0006}
      />
      {/* Fill from the far side, no shadow. */}
      <directionalLight position={[-6, 4, -7]} intensity={1.5} color="#9fb4cc" />
      {/* Rim light along the car's flank to separate body from background. */}
      <directionalLight position={[0, 2.2, -9]} intensity={1.55} color="#ffb2a6" />

      {grid ? (
        <Grid
          position={[0, 0.001, 0]}
          args={[60, 60]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#23272e"
          sectionSize={4}
          sectionThickness={1}
          sectionColor="#333942"
          fadeDistance={gridFade}
          fadeStrength={1.4}
          infiniteGrid
        />
      ) : null}
    </>
  )
}
