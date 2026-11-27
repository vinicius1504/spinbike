"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { RaceSim } from "@/lib/race";
import { LANE_WIDTH, Track, type TimeOfDay, type WorldId } from "./track";
import { World } from "./World";
import { Backdrop, SKY, SUN_DIR } from "./Backdrop";
import { Rider, type RiderHandle } from "./Rider";

type Props = {
  world: WorldId;
  time: TimeOfDay;
  sim: RaceSim;
  /** lido a cada quadro, sem re-render do React */
  getLive: () => { speedKmh: number; cadenceRpm: number };
};

export default function RaceScene(props: Props) {
  const sky = SKY[props.time];
  return (
    <Canvas
      shadows={props.time === "dia"}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ fov: 60, near: 0.2, far: 1600, position: [0, 3, -8] }}
      style={{ position: "absolute", inset: 0 }}
    >
      <color attach="background" args={[sky.horizon]} />
      <fog attach="fog" args={[sky.horizon, sky.fogNear, sky.fogFar]} />
      {props.time === "noite" && <Stars radius={700} depth={100} count={2500} factor={7} fade speed={0.3} />}
      <Backdrop world={props.world} time={props.time} />
      <Inner {...props} />
    </Canvas>
  );
}

function Inner({ world, time, sim, getLive }: Props) {
  const night = time === "noite";
  const track = useMemo(() => new Track(world), [world]);
  const riders = useRef<Record<string, RiderHandle | null>>({});
  const anim = useRef<Record<string, { crank: number; wheel: number }>>({});
  const sun = useRef<THREE.DirectionalLight>(null);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const lamp = useRef<THREE.SpotLight>(null);
  const lampTarget = useMemo(() => new THREE.Object3D(), []);
  const { camera } = useThree();
  const camPos = useRef(new THREE.Vector3());
  const camLook = useRef(new THREE.Vector3());
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() }), []);
  const firstFrame = useRef(true);

  useFrame((_, rawDt) => {
    // a simulação aceita passos maiores (aba lenta) sem perder tempo de corrida;
    // a animação usa um passo limitado para não "teleportar"
    const live = getLive();
    sim.step(Math.min(rawDt, 1), live.speedKmh);
    const dt = Math.min(rawDt, 0.1);

    for (const r of sim.racers) {
      const h = riders.current[r.id];
      const g = h?.group;
      if (!g) continue;
      track.pointAt(r.distanceM, r.lane * LANE_WIDTH, tmp.p);
      track.tangentAt(r.distanceM, tmp.t);
      g.position.copy(tmp.p);
      g.rotation.y = Math.atan2(tmp.t.x, tmp.t.z);
      const a = (anim.current[r.id] ??= { crank: Math.random() * 6, wheel: 0 });
      const cadence = r.isPlayer ? live.cadenceRpm : r.speedKmh / 0.266;
      a.crank += (cadence / 60) * Math.PI * 2 * dt;
      a.wheel += (r.speedKmh / 3.6 / 0.34) * dt;
      h.pose(a.crank, a.wheel);
    }

    // câmera atrás e acima de você, olhando para a frente da pista
    const d = sim.player.distanceM;
    track.pointAt(d - 6.2, 0, tmp.a).setY(2.5);
    track.pointAt(d + 14, 0, tmp.b).setY(1.1);
    if (firstFrame.current) {
      camPos.current.copy(tmp.a);
      camLook.current.copy(tmp.b);
      firstFrame.current = false;
    } else {
      const k = 1 - Math.exp(-Math.min(rawDt, 1) * 4);
      camPos.current.lerp(tmp.a, k);
      camLook.current.lerp(tmp.b, k);
    }
    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);

    // a luz do sol (e a área de sombra) acompanha você
    track.pointAt(d + 12, 0, tmp.p);
    if (sun.current) {
      sunTarget.position.copy(tmp.p);
      sunTarget.updateMatrixWorld();
      sun.current.position.copy(tmp.p).addScaledVector(SUN_DIR[time], 160);
    }
    if (lamp.current) {
      track.pointAt(d + 0.6, 0, tmp.a).setY(1.0);
      lamp.current.position.copy(tmp.a);
      track.pointAt(d + 20, 0, tmp.b);
      lampTarget.position.copy(tmp.b);
      lampTarget.updateMatrixWorld();
    }
  });

  return (
    <>
      <primitive object={sunTarget} />
      {night ? (
        <>
          <hemisphereLight args={["#5266a8", "#161c26", 1.25]} />
          <directionalLight ref={sun} target={sunTarget} intensity={0.9} color="#a9bcff" />
          <primitive object={lampTarget} />
          <spotLight ref={lamp} target={lampTarget} angle={0.55} penumbra={0.7} intensity={90} distance={55} decay={1.3} color="#fff3d6" />
        </>
      ) : (
        <>
          <hemisphereLight args={["#dcecff", "#8a8f6c", 1.35]} />
          <directionalLight
            ref={sun}
            target={sunTarget}
            intensity={2.6}
            color="#fff1d6"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.06}
            shadow-camera-left={-55}
            shadow-camera-right={55}
            shadow-camera-top={55}
            shadow-camera-bottom={-55}
            shadow-camera-near={10}
            shadow-camera-far={420}
          />
        </>
      )}
      <World track={track} world={world} time={time} />
      {sim.racers.map((r) => (
        <group key={r.id}>
          <Rider ref={(h) => { riders.current[r.id] = h; }} color={r.color} night={night} />
          {!r.isPlayer && <BotLabel id={r.id} name={r.name} color={r.color} riders={riders} />}
        </group>
      ))}
    </>
  );
}

/** Placa com o nome do bot, desenhada num canvas (sem DOM dentro do 3D). */
function BotLabel({ id, name, color, riders }: { id: string; name: string; color: string; riders: React.RefObject<Record<string, RiderHandle | null>> }) {
  const sprite = useRef<THREE.Sprite>(null);
  const material = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "rgba(11,13,16,0.78)";
    g.beginPath();
    g.roundRect(4, 8, 248, 48, 24);
    g.fill();
    g.fillStyle = color;
    g.font = "600 30px Inter, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(name, 128, 33);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    // tamanho fixo na tela: legível de perto e de longe
    return new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, sizeAttenuation: false });
  }, [name, color]);
  useFrame(() => {
    const target = riders.current?.[id]?.group;
    if (sprite.current && target) sprite.current.position.set(target.position.x, target.position.y + 2.3, target.position.z);
  });
  return <sprite ref={sprite} material={material} scale={[0.14, 0.035, 1]} />;
}
