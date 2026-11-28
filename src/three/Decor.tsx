"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { rng } from "@/lib/race";
import { ROAD_HALF_WIDTH, type Track } from "./track";
import type { HeightFn } from "./terrain";
import { Instanced, flat, makeGeos, partAt, pick, scatter, type Item } from "./kit";

/** Largura da faixa de estacionamento da cidade (de cada lado). */
export const CITY_PARK = 2.4;

const HW = ROAD_HALF_WIDTH;

function useKit() {
  return useMemo(() => ({ g: makeGeos(), mat: flat(), glow: new THREE.MeshBasicMaterial() }), []);
}

// ================================================================ cidade

const CAR_COLORS = ["#d94f4f", "#3f7fd9", "#f2c94c", "#f4f4f2", "#2f3640", "#4caf7a", "#e8873a", "#8e6fd1", "#9aa3ad"];
const CROSSING_EVERY = 210;

export function CityDecor({ track, night }: { track: Track; night: boolean }) {
  const { g, mat, glow } = useKit();

  const d = useMemo(() => {
    const rand = rng(301);
    const boxes: Item[] = []; // peças pintadas (recebem luz)
    const wheels: Item[] = [];
    const lights: Item[] = []; // peças que brilham
    const cyls: Item[] = [];
    const paint: Item[] = []; // pintura no asfalto
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const nearCrossing = (dist: number) => Math.abs(((dist + CROSSING_EVERY / 2) % CROSSING_EVERY) - CROSSING_EVERY / 2) < 14;

    // ---- carros estacionados
    for (let dist = 24; dist < track.length - 12; dist += 6.5) {
      for (const side of [-1, 1]) {
        if (rand() > 0.42 || nearCrossing(dist)) continue;
        track.pointAt(dist, side * (HW + 1.25), p);
        track.tangentAt(dist, t);
        const rot = Math.atan2(t.x, t.z) + (side < 0 ? Math.PI : 0);
        const color = pick(CAR_COLORS, rand());
        const van = rand() < 0.18;
        const len = van ? 4.8 : 4.2;
        const bodyH = van ? 1.25 : 0.62;
        boxes.push(partAt(p.x, p.z, rot, 0, 0.3 + bodyH / 2, 0, 1.8, bodyH, len, color));
        if (!van) {
          boxes.push(partAt(p.x, p.z, rot, 0, 1.2, -0.25, 1.6, 0.56, 2.2, "#26303a"));
          boxes.push(partAt(p.x, p.z, rot, 0, 1.52, -0.25, 1.64, 0.09, 2.05, color));
        } else {
          boxes.push(partAt(p.x, p.z, rot, 0, 1.25, len / 2 - 0.55, 1.7, 0.5, 0.9, "#26303a"));
        }
        // para-choques, retrovisores e grade
        for (const lz of [-len / 2 - 0.04, len / 2 + 0.04]) boxes.push(partAt(p.x, p.z, rot, 0, 0.4, lz, 1.86, 0.2, 0.14, "#22252a"));
        for (const lx of [-0.98, 0.98]) boxes.push(partAt(p.x, p.z, rot, lx, 1.0, len * (van ? 0.3 : 0.14), 0.16, 0.1, 0.2, color));
        boxes.push(partAt(p.x, p.z, rot, 0, 0.62, len / 2 + 0.02, 0.7, 0.14, 0.05, "#22252a"));
        for (const lx of [-0.86, 0.86]) for (const lz of [-len / 2 + 0.85, len / 2 - 0.85]) wheels.push(partAt(p.x, p.z, rot, lx * 1.02, 0.33, lz, 0.06, 0.17, 0.17, "#c9ced6"));
        for (const lx of [-0.86, 0.86]) for (const lz of [-len / 2 + 0.85, len / 2 - 0.85]) wheels.push(partAt(p.x, p.z, rot, lx, 0.33, lz, 0.24, 0.33, 0.33, "#17181b"));
        for (const lx of [-0.6, 0.6]) {
          lights.push(partAt(p.x, p.z, rot, lx, 0.62, len / 2 + 0.01, 0.36, 0.16, 0.05, night ? "#8a8468" : "#fff6cf"));
          lights.push(partAt(p.x, p.z, rot, lx, 0.62, -len / 2 - 0.01, 0.36, 0.14, 0.05, night ? "#7a1a16" : "#c0302a"));
        }
      }
    }

    // ---- faixas de pedestre + semáforos
    for (let dist = CROSSING_EVERY / 2; dist < track.length - 20; dist += CROSSING_EVERY) {
      track.tangentAt(dist, t);
      const rot = Math.atan2(t.x, t.z);
      for (let k = -4; k <= 4; k++) {
        track.pointAt(dist, k * 1.05, p);
        paint.push({ x: p.x, y: 0.03, z: p.z, rotY: rot, sx: 0.55, sy: 0.02, sz: 3.4, color: "#f1f1ee" });
      }
      for (const side of [-1, 1]) {
        const post = track.pointAt(dist - side * 3, side * (HW + CITY_PARK + 0.5));
        cyls.push({ x: post.x, y: 2.8, z: post.z, sx: 0.09, sy: 5.6, sz: 0.09, color: "#2e3238" });
        const arm = track.pointAt(dist - side * 3, side * (HW + CITY_PARK + 0.5 - 2.3));
        boxes.push({ x: arm.x, y: 5.5, z: arm.z, rotY: rot, sx: 4.6, sy: 0.12, sz: 0.12, color: "#2e3238" });
        const head = track.pointAt(dist - side * 3, side * (HW - 0.2));
        boxes.push({ x: head.x, y: 5.0, z: head.z, rotY: rot, sx: 0.4, sy: 1.15, sz: 0.36, color: "#1d2024" });
        // luzes viradas para quem vem pedalando (lado -z do objeto)
        [["#ff5147", 5.35, false], ["#ffc93d", 5.0, false], ["#3dff7a", 4.65, true]].forEach(([c, y, on]) =>
          lights.push(partAt(head.x, head.z, rot, 0, y as number, -0.19, 0.24, 0.24, 0.04, on ? (c as string) : `#${new THREE.Color(c as string).multiplyScalar(0.22).getHexString()}`)),
        );
      }
    }

    // ---- mobiliário de calçada
    let side = 1;
    const walk = HW + CITY_PARK;
    for (let dist = 12; dist < track.length; dist += 22) {
      side = -side;
      if (nearCrossing(dist)) continue;
      track.tangentAt(dist, t);
      const rot = Math.atan2(t.x, t.z);
      const kind = rand();
      if (kind < 0.4) {
        // banco de frente para a rua
        const c = track.pointAt(dist, side * (walk + 3.6));
        const back = side > 0 ? 0.26 : -0.26;
        boxes.push(partAt(c.x, c.z, rot, 0, 0.62, 0, 0.5, 0.08, 1.7, "#a9794b"));
        boxes.push(partAt(c.x, c.z, rot, -back, 0.92, 0, 0.08, 0.46, 1.7, "#a9794b"));
        for (const lz of [-0.7, 0.7]) boxes.push(partAt(c.x, c.z, rot, 0, 0.38, lz, 0.42, 0.44, 0.08, "#2e3238"));
        const bin = track.pointAt(dist + 1.7, side * (walk + 3.6));
        cyls.push({ x: bin.x, y: 0.58, z: bin.z, sx: 0.27, sy: 0.84, sz: 0.27, color: "#2f7d5b" });
      } else if (kind < 0.6) {
        const h = track.pointAt(dist, side * (walk + 0.55));
        cyls.push({ x: h.x, y: 0.5, z: h.z, sx: 0.16, sy: 0.68, sz: 0.16, color: "#d2362f" });
        cyls.push({ x: h.x, y: 0.88, z: h.z, sx: 0.2, sy: 0.1, sz: 0.2, color: "#b22a25" });
      } else if (kind < 0.8) {
        // banca / quiosque
        const c = track.pointAt(dist, side * (walk + 3.4));
        const col = pick(["#d9534a", "#3d8fb3", "#e2a93b"], rand());
        boxes.push(partAt(c.x, c.z, rot, 0, 1.3, 0, 1.6, 2.3, 2.4, "#ece7dc"));
        boxes.push(partAt(c.x, c.z, rot, 0, 2.6, 0, 2.2, 0.22, 3, col));
        boxes.push(partAt(c.x, c.z, rot, side > 0 ? -0.82 : 0.82, 1.5, 0, 0.06, 0.9, 1.8, "#26303a"));
      } else {
        // floreira com arbusto
        const c = track.pointAt(dist, side * (walk + 0.9));
        boxes.push({ x: c.x, y: 0.42, z: c.z, rotY: rot, sx: 0.8, sy: 0.5, sz: 1.8, color: "#8b8f94" });
        boxes.push({ x: c.x, y: 0.85, z: c.z, rotY: rot, sx: 0.66, sy: 0.5, sz: 1.6, color: pick(["#4f8a45", "#5c9a4c", "#d86b8a"], rand()) });
      }
    }
    return { boxes, wheels, lights, cyls, paint };
  }, [track, night]);

  return (
    <>
      <Instanced items={d.boxes} geometry={g.box} material={mat} />
      <Instanced items={d.wheels} geometry={g.wheel} material={mat} shadow={false} />
      <Instanced items={d.cyls} geometry={g.cyl} material={mat} />
      <Instanced items={d.lights} geometry={g.box} material={glow} shadow={false} />
      <Instanced items={d.paint} geometry={g.box} material={mat} shadow={false} />
    </>
  );
}

// ================================================================ floresta

const FLOWERS = ["#ffffff", "#ffd84a", "#ff8fb8", "#b58cff", "#ff6b5a"];

export function ForestDecor({ track, height, night }: { track: Track; height: HeightFn; night: boolean }) {
  const { g, mat, glow } = useKit();

  const d = useMemo(() => {
    const boxes: Item[] = [];
    const cyls: Item[] = [];
    const cones: Item[] = [];
    const logs: Item[] = [];
    const prisms: Item[] = [];
    const dots: Item[] = [];
    const glowBoxes: Item[] = [];
    const flies: Item[] = [];

    // cogumelos em grupinhos
    for (const s of scatter(track, 501, { every: 11, minOff: HW + 2.1, maxOff: 16, perSample: 2, clearance: HW + 1.9 })) {
      const n = 1 + Math.floor(s.r * 3);
      for (let k = 0; k < n; k++) {
        const x = s.x + Math.cos(k * 2.1 + s.r2 * 6) * 0.35 * k;
        const z = s.z + Math.sin(k * 2.1 + s.r2 * 6) * 0.35 * k;
        const sc = 0.7 + ((s.r2 * 7 + k) % 1) * 0.7;
        const y = height(x, z);
        cyls.push({ x, y: y + 0.13 * sc, z, sx: 0.06 * sc, sy: 0.26 * sc, sz: 0.06 * sc, color: "#f3ead8" });
        cones.push({ x, y: y + 0.33 * sc, z, rotY: k, sx: 0.24 * sc, sy: 0.2 * sc, sz: 0.24 * sc, color: s.r2 < 0.75 ? "#d8362f" : "#c98a3c" });
      }
    }
    // troncos caídos e tocos
    for (const s of scatter(track, 502, { every: 38, minOff: HW + 3.2, maxOff: 28, perSample: 1, clearance: HW + 3 })) {
      const y = height(s.x, s.z);
      if (s.r < 0.55) {
        const len = 2.2 + s.r2 * 2.4;
        logs.push({ x: s.x, y: y + 0.32, z: s.z, rotY: s.r2 * 6, sx: len, sy: 0.32, sz: 0.32, color: "#6f5238" });
      } else {
        cyls.push({ x: s.x, y: y + 0.24, z: s.z, sx: 0.42, sy: 0.5, sz: 0.42, color: "#6f5238" });
        cyls.push({ x: s.x, y: y + 0.5, z: s.z, sx: 0.36, sy: 0.03, sz: 0.36, color: "#d8b98a" });
      }
    }
    // flores na beira da estrada
    for (const s of scatter(track, 503, { every: 4, minOff: HW + 1.9, maxOff: 14, perSample: 3, clearance: HW + 1.8 })) {
      dots.push({ x: s.x, y: height(s.x, s.z) + 0.16, z: s.z, sx: 0.11, sy: 0.11, sz: 0.11, color: pick(FLOWERS, s.r) });
    }
    // cabanas de madeira
    for (const s of scatter(track, 504, { every: 380, minOff: 24, maxOff: 46, perSample: 1, clearance: 21 })) {
      const y = height(s.x, s.z);
      const rot = s.r * 6;
      boxes.push(partAt(s.x, s.z, rot, 0, y + 1.6, 0, 6, 3.6, 7, "#8a6442"));
      boxes.push(partAt(s.x, s.z, rot, 0, y + 0.2, 0, 6.6, 0.5, 7.6, "#77797c"));
      prisms.push(partAt(s.x, s.z, rot, 0, y + 3.4 + 1.3, 0, 4.4, 2.8, 8, s.r2 < 0.5 ? "#7d2f2a" : "#3f5a3a"));
      boxes.push(partAt(s.x, s.z, rot, 1.6, y + 5.2, -1.8, 0.8, 2.2, 0.8, "#6e6f72"));
      boxes.push(partAt(s.x, s.z, rot, 0, y + 1.2, 3.52, 1.2, 2.2, 0.1, "#5a3f28"));
      for (const lx of [-1.9, 1.9]) glowBoxes.push(partAt(s.x, s.z, rot, lx, y + 2, 3.52, 1, 1, 0.08, night ? "#ffd27a" : "#9fc4dc"));
      // pilha de lenha
      for (let k = 0; k < 3; k++) logs.push(partAt(s.x, s.z, rot, -3.7, y + 0.28 + (k === 2 ? 0.45 : 0), -1 + (k % 2) * 0.55 + (k === 2 ? 0.27 : 0), 0.28, 0.28, 1.6, "#7a5a3c"));
    }
    // vaga-lumes
    if (night) {
      for (const s of scatter(track, 505, { every: 3, minOff: HW + 0.5, maxOff: 26, perSample: 2, clearance: HW })) {
        flies.push({ x: s.x, y: height(s.x, s.z) + 0.5 + s.r2 * 2.4, z: s.z, sx: 0.06, sy: 0.06, sz: 0.06, color: s.r < 0.8 ? "#e6ff7a" : "#fff3a6" });
      }
    }
    return { boxes, cyls, cones, logs, prisms, dots, glowBoxes, flies };
  }, [track, height, night]);

  const logGeo = useMemo(() => {
    const c = new THREE.CylinderGeometry(1, 1, 1, 7);
    c.rotateZ(Math.PI / 2);
    return c;
  }, []);

  return (
    <>
      <Instanced items={d.boxes} geometry={g.box} material={mat} />
      <Instanced items={d.cyls} geometry={g.cyl6} material={mat} shadow={false} />
      <Instanced items={d.cones} geometry={g.cone} material={mat} shadow={false} />
      <Instanced items={d.logs} geometry={logGeo} material={mat} />
      <Instanced items={d.prisms} geometry={g.prism} material={mat} />
      <Instanced items={d.dots} geometry={g.ico} material={mat} shadow={false} />
      <Instanced items={d.glowBoxes} geometry={g.box} material={glow} shadow={false} />
      <Instanced items={d.flies} geometry={g.ico} material={glow} shadow={false} />
    </>
  );
}

// ================================================================ campo

export function FieldDecor({ track, height, night }: { track: Track; height: HeightFn; night: boolean }) {
  const { g, mat } = useKit();

  const d = useMemo(() => {
    const rand = rng(701);
    const boxes: Item[] = [];
    const cyls: Item[] = [];
    const cones: Item[] = [];
    const dots: Item[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();

    // vacas pastando
    for (const s of scatter(track, 702, { every: 42, minOff: 15, maxOff: 95, perSample: 2, clearance: 13.5 })) {
      const y = height(s.x, s.z);
      const rot = s.r * 6.28;
      const brown = s.r2 < 0.3;
      const body = brown ? "#8b5a3c" : "#f4f1ea";
      const grazing = s.r2 > 0.55;
      boxes.push(partAt(s.x, s.z, rot, 0, y + 1.05, 0, 0.78, 0.74, 1.55, body));
      if (!brown) {
        boxes.push(partAt(s.x, s.z, rot, 0, y + 1.14, -0.25, 0.8, 0.5, 0.55, "#26282c"));
        boxes.push(partAt(s.x, s.z, rot, 0.2, y + 1.2, 0.42, 0.42, 0.42, 0.34, "#26282c"));
      }
      boxes.push(partAt(s.x, s.z, rot, 0, y + (grazing ? 0.55 : 1.32), 1.0, 0.44, 0.46, 0.56, body));
      boxes.push(partAt(s.x, s.z, rot, 0, y + (grazing ? 0.42 : 1.22), 1.3, 0.34, 0.26, 0.16, "#e7a9a0"));
      for (const lx of [-0.26, 0.26]) for (const lz of [-0.58, 0.58]) {
        boxes.push(partAt(s.x, s.z, rot, lx, y + 0.34, lz, 0.17, 0.7, 0.17, brown ? "#6e452c" : "#e3dfd6"));
        boxes.push(partAt(s.x, s.z, rot, lx, y + 0.05, lz, 0.19, 0.1, 0.2, "#3a332c"));
      }
      // orelhas, chifres, rabo e úbere
      const hy = y + (grazing ? 0.55 : 1.32);
      for (const lx of [-0.3, 0.3]) {
        boxes.push(partAt(s.x, s.z, rot, lx, hy + 0.14, 0.86, 0.2, 0.1, 0.07, body));
        boxes.push(partAt(s.x, s.z, rot, lx * 0.55, hy + 0.3, 0.9, 0.05, 0.16, 0.05, "#e9dfc8"));
      }
      boxes.push(partAt(s.x, s.z, rot, 0, y + 0.95, -0.8, 0.05, 0.62, 0.05, body));
      boxes.push(partAt(s.x, s.z, rot, 0, y + 0.6, -0.81, 0.09, 0.14, 0.09, "#3a332c"));
      boxes.push(partAt(s.x, s.z, rot, 0, y + 0.64, -0.35, 0.32, 0.14, 0.36, "#e7a9a0"));
    }

    // postes de madeira com fios, de um lado só
    const off = -(HW + 5.6);
    let prev: THREE.Vector3 | null = null;
    for (let dist = 0; dist <= track.length; dist += 38) {
      track.pointAt(dist, off, p);
      track.tangentAt(dist, t);
      const rot = Math.atan2(t.x, t.z);
      if (dist < track.length - 10) {
        cyls.push({ x: p.x, y: 3.9, z: p.z, sx: 0.13, sy: 7.8, sz: 0.13, color: "#6f5238" });
        boxes.push({ x: p.x, y: 7.2, z: p.z, rotY: rot, sx: 2, sy: 0.14, sz: 0.14, color: "#6f5238" });
      }
      if (prev) {
        const dx = p.x - prev.x;
        const dz = p.z - prev.z;
        const len = Math.hypot(dx, dz);
        const wr = Math.atan2(dx, dz);
        for (const lx of [-0.85, 0.85]) boxes.push(partAt((p.x + prev.x) / 2, (p.z + prev.z) / 2, wr, lx, 7.3, 0, 0.035, 0.035, len, "#1c1d20"));
      }
      prev = p.clone();
    }

    // flores entre o acostamento e a cerca
    for (const s of scatter(track, 703, { every: 3, minOff: HW + 1.8, maxOff: HW + 3.3, perSample: 3, clearance: HW + 1.7 })) {
      dots.push({ x: s.x, y: 0.16, z: s.z, sx: 0.12, sy: 0.12, sz: 0.12, color: pick(["#ff5a4a", "#ffd84a", "#ffffff", "#ff9fc4"], s.r) });
    }

    // silos e caixa d'água espalhados
    for (const s of scatter(track, 704, { every: 300, minOff: 34, maxOff: 80, perSample: 1, clearance: 30 })) {
      const y = height(s.x, s.z);
      cyls.push({ x: s.x, y: y + 4.5, z: s.z, sx: 1.9, sy: 9.4, sz: 1.9, color: "#cfd4d8" });
      cones.push({ x: s.x, y: y + 9.2 + 0.9, z: s.z, sx: 2.05, sy: 1.8, sz: 2.05, color: "#9aa0a6" });
      cyls.push({ x: s.x + 4.4, y: y + 3.4, z: s.z + 1, sx: 1.5, sy: 7, sz: 1.5, color: "#d9dcdf" });
      cones.push({ x: s.x + 4.4, y: y + 6.9 + 0.7, z: s.z + 1, sx: 1.65, sy: 1.4, sz: 1.65, color: "#9aa0a6" });
    }

    const turbines = scatter(track, 705, { every: 230, minOff: 70, maxOff: 190, perSample: 1, clearance: 60 }).map((s) => ({ x: s.x, z: s.z, y: height(s.x, s.z), rot: s.r * 6.28, phase: s.r2 * 6 }));
    const balloons = Array.from({ length: 5 }, (_, i) => {
      const a = rand() * Math.PI * 2;
      const r = 120 + rand() * 300;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 70 + rand() * 80, color: pick(["#e5533d", "#f2b632", "#3d8fd9", "#8e5fd1", "#3fb37a"], rand()), stripe: pick(["#ffffff", "#ffe9a8", "#1f2937"], rand()), phase: i * 1.7 };
    });
    return { boxes, cyls, cones, dots, turbines, balloons };
  }, [track, height]);

  return (
    <>
      <Instanced items={d.boxes} geometry={g.box} material={mat} />
      <Instanced items={d.cyls} geometry={g.cyl} material={mat} />
      <Instanced items={d.cones} geometry={g.cone} material={mat} />
      <Instanced items={d.dots} geometry={g.ico} material={mat} shadow={false} />
      {d.turbines.map((t, i) => (
        <Turbine key={i} {...t} night={night} />
      ))}
      {d.balloons.map((b, i) => (
        <Balloon key={i} {...b} />
      ))}
    </>
  );
}

const TOWER_H = 42;

function Turbine({ x, y, z, rot, phase, night }: { x: number; y: number; z: number; rot: number; phase: number; night: boolean }) {
  const rotor = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (rotor.current) rotor.current.rotation.z = phase + clock.elapsedTime * 0.9;
  });
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh position-y={TOWER_H / 2} castShadow>
        <cylinderGeometry args={[0.55, 1.2, TOWER_H, 7]} />
        <meshLambertMaterial color="#eef0f2" flatShading />
      </mesh>
      <mesh position={[0, TOWER_H + 0.4, 0.6]} castShadow>
        <boxGeometry args={[1.5, 1.5, 4.2]} />
        <meshLambertMaterial color="#e2e5e8" flatShading />
      </mesh>
      <group ref={rotor} position={[0, TOWER_H + 0.4, 2.9]}>
        <mesh rotation-x={Math.PI / 2}>
          <coneGeometry args={[0.8, 1.6, 6]} />
          <meshLambertMaterial color="#e2e5e8" flatShading />
        </mesh>
        {[0, 1, 2].map((k) => (
          <group key={k} rotation-z={(k * Math.PI * 2) / 3}>
            <mesh position-y={9.5} castShadow>
              <boxGeometry args={[1.2, 18, 0.22]} />
              <meshLambertMaterial color="#f6f7f8" flatShading />
            </mesh>
          </group>
        ))}
      </group>
      {night && (
        <mesh position={[0, TOWER_H + 1.4, 0]} scale={0.35}>
          <icosahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color="#ff3b30" />
        </mesh>
      )}
    </group>
  );
}

function Balloon({ x, y, z, color, stripe, phase }: { x: number; y: number; z: number; color: string; stripe: string; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.position.set(x + Math.sin(t * 0.03 + phase) * 30, y + Math.sin(t * 0.25 + phase) * 2.5, z + Math.cos(t * 0.025 + phase) * 30);
  });
  return (
    <group ref={ref} position={[x, y, z]}>
      <mesh scale={[8, 9.5, 8]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshLambertMaterial color={color} flatShading />
      </mesh>
      <mesh scale={[8.15, 2.2, 8.15]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshLambertMaterial color={stripe} flatShading />
      </mesh>
      <mesh position-y={-9.5} rotation-x={Math.PI}>
        <coneGeometry args={[4.2, 5, 8, 1, true]} />
        <meshLambertMaterial color={color} flatShading side={THREE.DoubleSide} />
      </mesh>
      <mesh position-y={-14}>
        <boxGeometry args={[1.8, 1.5, 1.8]} />
        <meshLambertMaterial color="#8a6442" flatShading />
      </mesh>
    </group>
  );
}
