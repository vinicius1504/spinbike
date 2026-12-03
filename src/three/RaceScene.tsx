"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { RaceSim } from "@/lib/race";
import { LANE_WIDTH, Track, type TimeOfDay, type WorldId } from "./track";
import { World } from "./World";
import { Backdrop, SKY, SUN_DIR } from "./Backdrop";
import { Rider, type RiderHandle } from "./Rider";
import { Dog } from "./Dog";
import { setViewDistance, type Quality } from "./kit";
import { loadLevel, saveLevel } from "./perf";

type Props = {
  world: WorldId;
  time: TimeOfDay;
  sim: RaceSim;
  /** lido a cada quadro, sem re-render do React */
  getLive: () => { speedKmh: number; cadenceRpm: number };
  quality: Quality;
};

/** Teto de pixels desenhados por quadro: numa TV 4K, desenhar tudo em 4K é o que mais pesa. */
const MAX_PIXELS: Record<Quality, number> = { leve: 1280 * 720, auto: 1920 * 1080, alta: 2560 * 1440 };

function cappedDpr(quality: Quality, factor: number) {
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const area = typeof window === "undefined" ? 1920 * 1080 : Math.max(1, window.innerWidth * window.innerHeight);
  return Math.max(0.35, Math.min(dpr, Math.sqrt(MAX_PIXELS[quality] / area)) * factor);
}

/**
 * Degraus de economia. 0 = tudo ligado; 1 = sem sombras; daí em diante a imagem é desenhada
 * com menos pixels e esticada para a tela (é o que mais alivia uma placa integrada).
 */
const RES_SCALE = [1, 1, 0.8, 0.65, 0.5];
const MAX_LEVEL = RES_SCALE.length - 1;
/** nos primeiros segundos o navegador ainda está montando a pista: não conta como "travando" */
const WARMUP_MS = 6000;

function RaceScene(props: Props) {
  const sky = SKY[props.time];
  const weak = props.quality === "leve";
  const governed = props.quality !== "alta";
  const base = weak ? 1 : 0;
  // começa no nível em que a última corrida terminou, para não travar de novo até se ajustar
  const [level, setLevel] = useState(() => (governed ? Math.min(MAX_LEVEL, Math.max(base, loadLevel())) : 0));
  // em PC fraco a névoa fecha mais perto e o cenário além dela nem é desenhado
  const fogFar = sky.fogFar * (weak ? 0.6 : 1);
  const fogNear = sky.fogNear * (weak ? 0.8 : 1);

  useEffect(() => {
    setViewDistance(fogFar * 1.1);
    return () => setViewDistance(Infinity);
  }, [fogFar]);
  useEffect(() => {
    if (governed) saveLevel(level);
  }, [governed, level]);

  const shadows = props.time === "dia" && level === 0;
  return (
    <Canvas
      shadows={props.time === "dia" && !weak}
      dpr={cappedDpr(props.quality, RES_SCALE[level])}
      gl={{ antialias: !weak, powerPreference: "high-performance" }}
      camera={{ fov: 60, near: 0.2, far: 1600, position: [0, 3, -8] }}
      style={{ position: "absolute", inset: 0 }}
    >
      <color attach="background" args={[sky.horizon]} />
      <fog attach="fog" args={[sky.horizon, fogNear, fogFar]} />
      {props.time === "noite" && <Stars radius={700} depth={100} count={weak ? 1000 : 2500} factor={7} fade speed={0.3} />}
      {governed && <Governor level={level} min={base} max={MAX_LEVEL} onLevel={setLevel} />}
      <Backdrop world={props.world} time={props.time} />
      <Inner {...props} shadows={shadows} />
    </Canvas>
  );
}

/**
 * Mede os quadros por segundo e ajusta o degrau de economia sozinho.
 * Abaixo de ~40 fps por 3 s seguidos: desce um degrau. Com folga por 10 s: tenta subir um.
 * Se subir e voltar a travar duas vezes, desiste de subir e fica no degrau mais leve.
 */
function Governor({ level, min, max, onLevel }: { level: number; min: number; max: number; onLevel: (l: number) => void }) {
  const st = useRef({ born: 0, t0: 0, frames: 0, hz: 0, low: 0, high: 0, failedClimbs: 0, climbed: false });
  useFrame(() => {
    const s = st.current;
    const now = performance.now();
    if (!s.born) s.born = now;
    if (now - s.born < WARMUP_MS) return;
    if (!s.t0) {
      s.t0 = now;
      s.frames = 0;
      return;
    }
    s.frames++;
    const dt = now - s.t0;
    if (dt < 1000) return;
    const fps = (s.frames * 1000) / dt;
    s.t0 = now;
    s.frames = 0;
    s.hz = Math.max(s.hz, fps);
    // TV ligada a 30 Hz: o alvo é a taxa da tela, não 60
    const lower = s.hz > 50 ? 40 : s.hz * 0.7;
    const upper = s.hz > 50 ? 57 : s.hz * 0.95;
    s.low = fps < lower ? s.low + 1 : 0;
    s.high = fps >= upper ? s.high + 1 : 0;
    if (s.low >= 3) {
      s.low = 0;
      s.high = 0;
      if (level < max) {
        if (s.climbed) s.failedClimbs++;
        s.climbed = false;
        onLevel(level + 1);
      }
    } else if (s.high >= 10) {
      s.high = 0;
      if (level > min && s.failedClimbs < 2) {
        s.climbed = true;
        onLevel(level - 1);
      }
    }
  });
  return null;
}

function Inner({ world, time, sim, getLive, quality, shadows }: Props & { shadows: boolean }) {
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
            castShadow={shadows}
            shadow-mapSize={quality === "alta" ? [2048, 2048] : [1024, 1024]}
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
          {r.kind === "ciclista" ? (
            <Rider ref={(h) => { riders.current[r.id] = h; }} color={r.color} night={night} />
          ) : (
            <Dog ref={(h) => { riders.current[r.id] = h; }} kind={r.kind} />
          )}
          {!r.isPlayer && <BotLabel id={r.id} name={r.name} color={r.color} riders={riders} y={r.kind === "ciclista" ? 2.3 : r.kind === "pitmonster" ? 1.6 : 1.1} />}
        </group>
      ))}
    </>
  );
}

/** Placa com o nome do bot, desenhada num canvas (sem DOM dentro do 3D). */
function BotLabel({ id, name, color, riders, y }: { id: string; name: string; color: string; riders: React.RefObject<Record<string, RiderHandle | null>>; y: number }) {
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
    if (sprite.current && target) sprite.current.position.set(target.position.x, target.position.y + y, target.position.z);
  });
  return <sprite ref={sprite} material={material} scale={[0.14, 0.035, 1]} />;
}

// o painel da bike atualiza 2x por segundo; a cena 3D não precisa re-renderizar junto
export default memo(RaceScene);
