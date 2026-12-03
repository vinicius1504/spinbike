"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { rng } from "@/lib/race";
import { Instanced, type Item } from "./World";
import type { TimeOfDay, WorldId } from "./track";

export const SKY = {
  dia: { zenith: "#3d8fdc", horizon: "#cfe7f6", fogNear: 90, fogFar: 620 },
  noite: { zenith: "#040714", horizon: "#16203f", fogNear: 40, fogFar: 420 },
} as const;

/** Direção do sol/lua (a luz direcional usa a mesma). */
export const SUN_DIR = {
  dia: new THREE.Vector3(0.45, 0.62, -0.64).normalize(),
  noite: new THREE.Vector3(-0.5, 0.55, 0.67).normalize(),
};

function discTexture(inner: string, outer: string, hard: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(hard, inner);
  grad.addColorStop(Math.min(1, hard + 0.08), outer);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Céu em degradê, sol/lua, nuvens e horizonte. Acompanha a câmera, então nunca "chega". */
export function Backdrop({ world, time }: { world: WorldId; time: TimeOfDay }) {
  const group = useRef<THREE.Group>(null);
  const night = time === "noite";
  useFrame(({ camera }) => {
    group.current?.position.set(camera.position.x, 0, camera.position.z);
  });

  const dome = useMemo(() => {
    const g = new THREE.SphereGeometry(1350, 24, 14);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const zen = new THREE.Color(SKY[time].zenith);
    const hor = new THREE.Color(SKY[time].horizon);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.pow(Math.min(1, Math.max(0, pos.getY(i) / 1350)), 0.55);
      c.copy(hor).lerp(zen, t).toArray(col, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [time]);
  const domeMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }), []);

  const sunMat = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: night ? discTexture("#f4f1e4", "rgba(190,205,255,0.16)", 0.42) : discTexture("#fffbe8", "rgba(255,236,170,0.4)", 0.3),
        fog: false,
        depthWrite: false,
      }),
    [night],
  );
  const sunPos = SUN_DIR[time].clone().multiplyScalar(1200);

  const clouds = useMemo<Item[]>(() => {
    const rand = rng(77);
    const out: Item[] = [];
    for (let i = 0; i < (night ? 7 : 16); i++) {
      const a = rand() * Math.PI * 2;
      const r = 300 + rand() * 650;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const cy = 170 + rand() * 120;
      const s = 0.8 + rand() * 0.9;
      const n = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        out.push({
          x: cx + (k - n / 2) * 34 * s + rand() * 10,
          y: cy + rand() * 8,
          z: cz + (rand() - 0.5) * 30,
          rotY: rand() * 6,
          sx: (38 + rand() * 26) * s,
          sy: (13 + rand() * 8) * s,
          sz: (28 + rand() * 16) * s,
          color: night ? "#1b2440" : "#ffffff",
        });
      }
    }
    return out;
  }, [night]);

  const horizon = useMemo(() => {
    const rand = rng(world === "cidade" ? 5 : world === "floresta" ? 6 : 8);
    const peaks: Item[] = [];
    const caps: Item[] = [];
    const towers: Item[] = [];
    if (world === "cidade") {
      const cols = night ? ["#0c1326", "#0f1830", "#0a1020"] : ["#9db6cf", "#a9c0d6", "#8fabc6"];
      for (let i = 0; i < 150; i++) {
        const a = rand() * Math.PI * 2;
        const r = 620 + rand() * 330;
        const h = 50 + Math.pow(rand(), 2) * 230;
        towers.push({ x: Math.cos(a) * r, y: h / 2 - 5, z: Math.sin(a) * r, rotY: rand() * 3, sx: 26 + rand() * 30, sy: h, sz: 26 + rand() * 30, color: cols[Math.floor(rand() * 3)] });
      }
    } else {
      const forest = world === "floresta";
      const cols = night ? ["#101830", "#131d38", "#0d1428"] : forest ? ["#6f8fae", "#7d9cb8", "#62829f"] : ["#86a9a0", "#93b5a6", "#7a9d97"];
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2 + rand() * 0.15;
        const r = 760 + rand() * 240;
        const w = (forest ? 210 : 260) + rand() * 170;
        const h = (forest ? 190 : 90) + rand() * (forest ? 230 : 90);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const rot = rand() * 6;
        peaks.push({ x, y: h / 2 - 12, z, rotY: rot, sx: w, sy: h, sz: w, color: cols[Math.floor(rand() * 3)] });
        if (forest && h > 260) {
          const k = 0.3;
          caps.push({ x, y: h - 12 - (k * h) / 2 + 0.5, z, rotY: rot, sx: w * k * 1.03, sy: h * k, sz: w * k * 1.03, color: night ? "#3b4868" : "#f1f5f9" });
        }
      }
    }
    return { peaks, caps, towers };
  }, [world, night]);

  const geo = useMemo(
    () => ({ cloud: new THREE.IcosahedronGeometry(1, 1), cone: new THREE.ConeGeometry(1, 1, 6), box: new THREE.BoxGeometry(1, 1, 1) }),
    [],
  );
  const farMat = useMemo(() => new THREE.MeshLambertMaterial({ flatShading: true, fog: false }), []);
  const cloudMat = useMemo(() => new THREE.MeshLambertMaterial({ flatShading: true, fog: false, emissive: night ? "#000000" : "#c9d6e3", emissiveIntensity: 0.6 }), [night]);

  return (
    <group ref={group}>
      <mesh geometry={dome} material={domeMat} renderOrder={-10} frustumCulled={false} />
      <sprite material={sunMat} position={sunPos} scale={night ? [150, 150, 1] : [330, 330, 1]} renderOrder={-9} />
      <Instanced items={clouds} geometry={geo.cloud} material={cloudMat} shadow={false} cull={false} />
      <Instanced items={horizon.peaks} geometry={geo.cone} material={farMat} shadow={false} cull={false} />
      <Instanced items={horizon.caps} geometry={geo.cone} material={farMat} shadow={false} cull={false} />
      <Instanced items={horizon.towers} geometry={geo.box} material={farMat} shadow={false} cull={false} />
    </group>
  );
}
