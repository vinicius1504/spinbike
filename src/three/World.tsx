"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { rng } from "@/lib/race";
import { ROAD_HALF_WIDTH, type TimeOfDay, type Track, type WorldId } from "./track";
import { buildTerrain, makeHeight, type HeightFn } from "./terrain";
import { Instanced, flat, pick, scatter, type Item } from "./kit";
import { CITY_PARK, CityDecor, FieldDecor, ForestDecor } from "./Decor";

export { Instanced, type Item } from "./kit";

const ROAD: Record<WorldId, { asphalt: string; shoulder: string }> = {
  cidade: { asphalt: "#585b61", shoulder: "#c9cbcd" },
  floresta: { asphalt: "#605e59", shoulder: "#a08a66" },
  campo: { asphalt: "#67645d", shoulder: "#c2a878" },
};

export function World({ track, world, time }: { track: Track; world: WorldId; time: TimeOfDay }) {
  const night = time === "noite";
  const height = useMemo(() => makeHeight(world, track), [world, track]);
  const terrain = useMemo(() => buildTerrain(world, time, height), [world, time, height]);
  const groundMat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), []);

  const geo = useMemo(() => {
    const hw = ROAD_HALF_WIDTH;
    const park = world === "cidade" ? CITY_PARK : 0; // faixa de estacionamento
    return {
      road: track.strip(-hw - park, hw + park, 0.02),
      lineL: track.strip(-hw + 0.25, -hw + 0.42, 0.035),
      lineR: track.strip(hw - 0.42, hw - 0.25, 0.035),
      // cidade: calçada elevada; fora dela: acostamento de terra
      sideL: world === "cidade" ? track.strip(-hw - park - 4.5, -hw - park, 0.16) : track.strip(-hw - 1.6, -hw, 0.012),
      sideR: world === "cidade" ? track.strip(hw + park, hw + park + 4.5, 0.16) : track.strip(hw, hw + 1.6, 0.012),
    };
  }, [track, world]);
  const mats = useMemo(
    () => ({
      road: new THREE.MeshLambertMaterial({ color: ROAD[world].asphalt }),
      line: new THREE.MeshLambertMaterial({ color: "#f1f1ee" }),
      side: new THREE.MeshLambertMaterial({ color: ROAD[world].shoulder }),
    }),
    [world],
  );

  const dashes = useMemo<Item[]>(() => {
    const items: Item[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    for (let d = 0; d < track.length; d += 9) {
      track.pointAt(d, 0, p);
      track.tangentAt(d, t);
      items.push({ x: p.x, y: 0.03, z: p.z, rotY: Math.atan2(t.x, t.z), sx: 0.16, sy: 0.02, sz: 3.6, color: "#f1f1ee" });
    }
    return items;
  }, [track]);
  const boxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const plain = useMemo(() => flat(), []);

  return (
    <group>
      <mesh geometry={terrain} material={groundMat} receiveShadow />
      <mesh geometry={geo.road} material={mats.road} receiveShadow />
      <mesh geometry={geo.lineL} material={mats.line} receiveShadow />
      <mesh geometry={geo.lineR} material={mats.line} receiveShadow />
      <mesh geometry={geo.sideL} material={mats.side} receiveShadow />
      <mesh geometry={geo.sideR} material={mats.side} receiveShadow />
      <Instanced items={dashes} geometry={boxGeo} material={plain} shadow={false} />
      <StartGate track={track} />
      {world === "cidade" && <City track={track} night={night} />}
      {world === "cidade" && <CityDecor track={track} night={night} />}
      {world === "floresta" && <Forest track={track} height={height} />}
      {world === "floresta" && <ForestDecor track={track} height={height} night={night} />}
      {world === "campo" && <Field track={track} height={height} />}
      {world === "campo" && <FieldDecor track={track} height={height} night={night} />}
      {(world === "cidade" || night) && <StreetLights track={track} night={night} every={world === "cidade" ? 30 : 45} off={ROAD_HALF_WIDTH + (world === "cidade" ? CITY_PARK + 0.7 : 1.1)} />}
    </group>
  );
}

// ---------------------------------------------------------------- largada

function StartGate({ track }: { track: Track }) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 16;
    const g = c.getContext("2d")!;
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? "#15171a" : "#f4f4f4";
        g.fillRect(x * 8, y * 8, 8, 8);
      }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const p = track.pointAt(0);
  const t = track.tangentAt(0);
  const w = ROAD_HALF_WIDTH * 2;
  return (
    <group position={[p.x, 0, p.z]} rotation-y={Math.atan2(t.x, t.z)}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
        <planeGeometry args={[w, 1.8]} />
        <meshLambertMaterial map={tex} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (ROAD_HALF_WIDTH + 0.7), 0, 0]}>
          <mesh position-y={3.2} castShadow>
            <cylinderGeometry args={[0.22, 0.3, 6.4, 6]} />
            <meshLambertMaterial color="#20242b" flatShading />
          </mesh>
          <mesh position-y={0.3} castShadow>
            <cylinderGeometry args={[0.5, 0.6, 0.6, 6]} />
            <meshLambertMaterial color="#c8f031" flatShading />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 6.1, 0]} castShadow>
        <boxGeometry args={[w + 2.2, 1.3, 0.5]} />
        <meshLambertMaterial color="#20242b" flatShading />
      </mesh>
      {[-0.26, 0.26].map((z) => (
        <mesh key={z} position={[0, 6.1, z]} rotation-y={z > 0 ? 0 : Math.PI}>
          <planeGeometry args={[w + 1.6, 0.9]} />
          <meshBasicMaterial map={tex} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- cidade

const FLOOR_H = 3.2;
const WIN_W = 3;
const TILE = 8; // janelas por lado na textura

function windowsTexture(lit: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = lit ? "#000" : "#ffffff";
  g.fillRect(0, 0, 256, 256);
  const rand = rng(lit ? 42 : 7);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const r = rand();
      if (lit) {
        if (r > 0.42) continue;
        g.fillStyle = r < 0.3 ? "#ffd596" : r < 0.38 ? "#ffe9c4" : "#bcd8ff";
      } else {
        g.fillStyle = "#d8d5cf"; // moldura
        g.fillRect(x * 32 + 5, y * 32 + 5, 22, 22);
        g.fillStyle = r < 0.3 ? "#86a8c2" : r < 0.7 ? "#5f7f99" : "#4a6680";
      }
      g.fillRect(x * 32 + 7, y * 32 + 7, 18, 18);
      if (!lit) {
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.fillRect(x * 32 + 7, y * 32 + 7, 18, 6);
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Buf = { pos: number[]; uv: number[]; col: number[] };
const newBuf = (): Buf => ({ pos: [], uv: [], col: [] });
function quad(b: Buf, p: number[][], uv: number[][], c: THREE.Color) {
  for (const i of [0, 1, 2, 0, 2, 3]) {
    b.pos.push(p[i][0], p[i][1], p[i][2]);
    b.uv.push(uv[i][0], uv[i][1]);
    b.col.push(c.r, c.g, c.b);
  }
}
function toGeometry(b: Buf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
  g.computeVertexNormals();
  return g;
}
const ZERO_UV = [[0, 0], [0, 0], [0, 0], [0, 0]];

/** Caixa girada: paredes vão para `walls` (com janelas) e o topo para `roofs`. */
function addBox(walls: Buf, roofs: Buf, cx: number, y0: number, cz: number, sx: number, h: number, sz: number, rot: number, wall: THREE.Color, roof: THREE.Color, rand: () => number, windows = true) {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const corners = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]].map(([lx, lz]) => [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos]);
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const len = i % 2 === 0 ? sx : sz;
    const u0 = Math.floor(rand() * TILE) / TILE;
    const v0 = Math.floor(rand() * TILE) / TILE;
    const u1 = u0 + len / (WIN_W * TILE);
    const v1 = v0 + h / (FLOOR_H * TILE);
    quad(windows ? walls : roofs, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + h, b[1]], [a[0], y0 + h, a[1]]], windows ? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] : ZERO_UV, windows ? wall : roof);
  }
  quad(roofs, corners.map(([x, z]) => [x, y0 + h, z]), ZERO_UV, roof);
}

const AWNINGS = ["#c8473f", "#2f8f83", "#e0a530", "#3d6fb3", "#7a4fa0", "#e9e4d8"];
const NEON = ["#ff4fa3", "#35e0ff", "#ffe14a", "#6dff8a", "#ff8a3d", "#b08cff"];
const WALLS = ["#eadfce", "#dccbbb", "#cdd7df", "#e6e6e2", "#d9bca8", "#bcc8d0", "#f0e4c8", "#cbbcae", "#aebbc4", "#e2c9b4"];

function City({ track, night }: { track: Track; night: boolean }) {
  const { walls, roofs, trees, awnings, signs } = useMemo(() => {
    const awnings: Item[] = [];
    const signs: Item[] = [];
    const rand = rng(11);
    const w = newBuf();
    const r = newBuf();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const wallC = new THREE.Color();
    const roofC = new THREE.Color();
    const building = (d: number, side: number, off: number, deep: number, along: number, floors: number, tower: boolean, front: boolean) => {
      track.pointAt(d, side * off, p);
      if (track.distanceToRoad(p.x, p.z) < off - 1.5) return;
      track.tangentAt(d, t);
      const rot = Math.atan2(t.x, t.z);
      wallC.set(pick(WALLS, rand()));
      roofC.set(pick(["#6d7178", "#7b7f86", "#5f636a"], rand()));
      const h = floors * FLOOR_H;
      // térreo mais escuro (lojas)
      addBox(w, r, p.x, 0, p.z, deep + 0.3, FLOOR_H, along + 0.3, rot, wallC.clone().multiplyScalar(0.62), roofC, rand, false);
      addBox(w, r, p.x, FLOOR_H, p.z, deep, h, along, rot, wallC, roofC, rand);
      if (front) {
        // toldo da loja e letreiro vertical na fachada
        if (rand() < 0.75) {
          const q = track.pointAt(d, side * (off - deep / 2 - 0.8));
          awnings.push({ x: q.x, y: 2.8, z: q.z, rotY: rot, sx: 1.6, sy: 0.16, sz: along * 0.8, color: pick(AWNINGS, rand()) });
        }
        // vitrine e porta no térreo
        const g1 = track.pointAt(d, side * (off - deep / 2 - 0.2));
        awnings.push({ x: g1.x, y: 1.45, z: g1.z, rotY: rot, sx: 0.12, sy: 1.9, sz: along * 0.72, color: "#86a8c2" });
        const g2 = track.pointAt(d + along * 0.42, side * (off - deep / 2 - 0.22));
        awnings.push({ x: g2.x, y: 1.25, z: g2.z, rotY: rot, sx: 0.14, sy: 2.3, sz: 1.2, color: "#4a3a2c" });
        // parapeito no topo
        awnings.push({ x: p.x, y: FLOOR_H + h + 0.25, z: p.z, rotY: rot, sx: deep + 0.5, sy: 0.5, sz: along + 0.5, color: `#${wallC.clone().multiplyScalar(0.85).getHexString()}` });
        if (floors >= 3 && rand() < 0.5) {
          const q = track.pointAt(d + (rand() - 0.5) * along * 0.6, side * (off - deep / 2 - 0.32));
          signs.push({ x: q.x, y: FLOOR_H + 2 + rand() * 3, z: q.z, rotY: rot, sx: 0.5, sy: 2.6 + rand() * 2.2, sz: 0.9, color: pick(NEON, rand()) });
        }
      }
      let top = FLOOR_H + h;
      if (tower) {
        const extra = (3 + Math.floor(rand() * 8)) * FLOOR_H;
        addBox(w, r, p.x, top, p.z, Math.round((deep * 0.66) / WIN_W) * WIN_W, extra, Math.round((along * 0.66) / WIN_W) * WIN_W, rot, wallC, roofC, rand);
        top += extra;
      }
      // caixa d'água / ar-condicionado no topo
      const k = rand();
      addBox(w, r, p.x + (k - 0.5) * 3, top, p.z + (rand() - 0.5) * 3, 2 + k * 2, 1.2 + k * 1.5, 2 + rand() * 2, rot, wallC, roofC.clone().multiplyScalar(0.8), rand, false);
    };
    for (let d = 0; d < track.length; d += 20) {
      for (const side of [-1, 1]) {
        const deep = pick([12, 15, 18], rand());
        const along = pick([12, 15, 18], rand());
        const floors = 2 + Math.floor(rand() * 7);
        building(d + rand() * 2, side, ROAD_HALF_WIDTH + CITY_PARK + 5.5 + deep / 2, deep, along, floors, floors >= 6 && rand() < 0.4, true);
        // fileira de trás: torres
        const deep2 = pick([18, 21, 24], rand());
        building(d + 10, side, ROAD_HALF_WIDTH + CITY_PARK + 30 + deep2 / 2 + rand() * 14, deep2, pick([15, 18, 21], rand()), 8 + Math.floor(rand() * 16), rand() < 0.5, false);
      }
    }
    // árvores na calçada
    const trees: { x: number; z: number; r: number }[] = [];
    let side = 1;
    for (let d = 15; d < track.length; d += 30) {
      side = -side;
      track.pointAt(d + 15, side * (ROAD_HALF_WIDTH + CITY_PARK + 3.4), p);
      trees.push({ x: p.x, z: p.z, r: rand() });
    }
    return { walls: toGeometry(w), roofs: toGeometry(r), trees, awnings, signs };
  }, [track]);

  const wallMat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ map: windowsTexture(false), vertexColors: true, side: THREE.DoubleSide });
    if (night) {
      m.emissiveMap = windowsTexture(true);
      m.emissive = new THREE.Color("#ffffff");
      m.emissiveIntensity = 1.25;
    }
    return m;
  }, [night]);
  const roofMat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), []);
  // letreiros: acesos à noite, pintados de dia
  const signMat = useMemo(() => (night ? new THREE.MeshBasicMaterial() : flat()), [night]);

  const trunks = useMemo<Item[]>(() => trees.map((t) => ({ x: t.x, y: 1.3, z: t.z, sx: 0.16, sy: 2.4, sz: 0.16, color: "#5d4632" })), [trees]);
  const crowns = useMemo<Item[]>(
    () => trees.map((t) => ({ x: t.x, y: 3.6, z: t.z, rotY: t.r * 6, sx: 1.5 + t.r * 0.5, sy: 1.7 + t.r * 0.6, sz: 1.5 + t.r * 0.5, color: pick(["#4f8a45", "#5c9a4c", "#467d3f"], t.r) })),
    [trees],
  );
  const planters = useMemo<Item[]>(() => trees.map((t) => ({ x: t.x, y: 0.3, z: t.z, sx: 1.3, sy: 0.35, sz: 1.3, color: "#8b8f94" })), [trees]);
  const cyl = useMemo(() => new THREE.CylinderGeometry(1, 1.2, 1, 6), []);
  const ico = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const mat = useMemo(() => flat(), []);
  return (
    <>
      <mesh geometry={walls} material={wallMat} castShadow receiveShadow />
      <mesh geometry={roofs} material={roofMat} castShadow />
      <Instanced items={trunks} geometry={cyl} material={mat} />
      <Instanced items={crowns} geometry={ico} material={mat} />
      <Instanced items={planters} geometry={box} material={mat} shadow={false} />
      <Instanced items={awnings} geometry={box} material={mat} />
      <Instanced items={signs} geometry={box} material={signMat} shadow={false} />
    </>
  );
}

// ---------------------------------------------------------------- floresta

const PINE = ["#2f6a3a", "#387843", "#2a5f35", "#417f47", "#356f4a"];
const LEAF = ["#5c9a4c", "#6aa850", "#4f8a45", "#7bb257"];
const ROCK = ["#8d9196", "#7c8086", "#9a9da1"];

function usePineParts(pts: { x: number; z: number; r: number; r2: number }[], height: HeightFn) {
  return useMemo(() => {
    const trunks: Item[] = [];
    const cones: Item[] = [];
    for (const p of pts) {
      const s = 0.8 + p.r * 1.1;
      const y = height(p.x, p.z);
      const th = 1.8 * s;
      trunks.push({ x: p.x, y: y + th / 2, z: p.z, sx: 0.22 * s, sy: th, sz: 0.22 * s, color: "#5b4330" });
      const c = pick(PINE, p.r2);
      for (let k = 0; k < 4; k++) {
        const rad = (2.25 - k * 0.5) * s;
        cones.push({ x: p.x, y: y + th + (0.8 + k * 1.2) * s, z: p.z, rotY: p.r2 * 6 + k, sx: rad, sy: 2.4 * s, sz: rad, color: k % 2 ? pick(PINE, (p.r2 + 0.37) % 1) : c });
      }
    }
    return { trunks, cones };
  }, [pts, height]);
}

function useLeafyParts(pts: { x: number; z: number; r: number; r2: number }[], height: HeightFn) {
  return useMemo(() => {
    const trunks: Item[] = [];
    const blobs: Item[] = [];
    for (const p of pts) {
      const s = 0.9 + p.r * 0.9;
      const y = height(p.x, p.z);
      const th = 2.6 * s;
      trunks.push({ x: p.x, y: y + th / 2, z: p.z, sx: 0.26 * s, sy: th, sz: 0.26 * s, color: "#6a4f37" });
      const c = pick(LEAF, p.r2);
      blobs.push({ x: p.x, y: y + th + 1.2 * s, z: p.z, rotY: p.r * 6, sx: 2.3 * s, sy: 2 * s, sz: 2.3 * s, color: c });
      blobs.push({ x: p.x + 1.1 * s, y: y + th + 0.5 * s, z: p.z + 0.5 * s, rotY: p.r2 * 6, sx: 1.5 * s, sy: 1.3 * s, sz: 1.5 * s, color: c });
      blobs.push({ x: p.x - 0.9 * s, y: y + th + 0.7 * s, z: p.z - 0.7 * s, rotY: p.r2 * 3, sx: 1.4 * s, sy: 1.2 * s, sz: 1.4 * s, color: pick(LEAF, p.r) });
    }
    return { trunks, blobs };
  }, [pts, height]);
}

function useRocks(track: Track, height: HeightFn, seed: number, every: number, minOff = ROAD_HALF_WIDTH + 3) {
  return useMemo<Item[]>(
    () =>
      scatter(track, seed, { every, minOff, maxOff: 70, perSample: 1, clearance: minOff - 0.5 }).map((p) => {
        const s = 0.35 + p.r * 0.9;
        return { x: p.x, y: height(p.x, p.z) + s * 0.25, z: p.z, rotY: p.r2 * 6, sx: s * 1.3, sy: s * 0.8, sz: s, color: pick(ROCK, p.r2) };
      }),
    [track, height, seed, every, minOff],
  );
}

function useShared() {
  return useMemo(
    () => ({
      trunk: new THREE.CylinderGeometry(0.7, 1, 1, 5),
      cone: new THREE.ConeGeometry(1, 1, 8),
      ico: new THREE.IcosahedronGeometry(1, 0),
      ico1: new THREE.IcosahedronGeometry(1, 1),
      rock: new THREE.DodecahedronGeometry(1, 0),
      box: new THREE.BoxGeometry(1, 1, 1),
      mat: flat(),
    }),
    [],
  );
}

function Forest({ track, height }: { track: Track; height: HeightFn }) {
  const g = useShared();
  const pinePts = useMemo(() => scatter(track, 21, { every: 5, minOff: ROAD_HALF_WIDTH + 3.5, maxOff: 120, perSample: 5, clearance: ROAD_HALF_WIDTH + 3 }), [track]);
  const leafPts = useMemo(() => scatter(track, 22, { every: 22, minOff: ROAD_HALF_WIDTH + 5, maxOff: 80, perSample: 2, clearance: ROAD_HALF_WIDTH + 4.5 }), [track]);
  const pines = usePineParts(pinePts, height);
  const leafy = useLeafyParts(leafPts, height);
  const rocks = useRocks(track, height, 23, 14);
  const bushes = useMemo<Item[]>(
    () =>
      scatter(track, 24, { every: 7, minOff: ROAD_HALF_WIDTH + 2.2, maxOff: 30, perSample: 2, clearance: ROAD_HALF_WIDTH + 2 }).map((p) => {
        const s = 0.5 + p.r * 0.7;
        return { x: p.x, y: height(p.x, p.z) + s * 0.4, z: p.z, rotY: p.r2 * 6, sx: s * 1.3, sy: s, sz: s * 1.2, color: pick(["#3d7a3a", "#4b8a42", "#35693a"], p.r2) };
      }),
    [track, height],
  );
  return (
    <>
      <Instanced items={pines.trunks} geometry={g.trunk} material={g.mat} />
      <Instanced items={pines.cones} geometry={g.cone} material={g.mat} />
      <Instanced items={leafy.trunks} geometry={g.trunk} material={g.mat} />
      <Instanced items={leafy.blobs} geometry={g.ico} material={g.mat} />
      <Instanced items={rocks} geometry={g.rock} material={g.mat} />
      <Instanced items={bushes} geometry={g.ico} material={g.mat} shadow={false} />
    </>
  );
}

// ---------------------------------------------------------------- campo

function Field({ track, height }: { track: Track; height: HeightFn }) {
  const g = useShared();
  const leafPts = useMemo(() => scatter(track, 41, { every: 32, minOff: 14, maxOff: 170, perSample: 2, clearance: 13 }), [track]);
  const leafy = useLeafyParts(leafPts, height);
  const rocks = useRocks(track, height, 43, 40, ROAD_HALF_WIDTH + 7);

  const fence = useMemo<Item[]>(() => {
    const items: Item[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const off = ROAD_HALF_WIDTH + 3.6;
    for (let d = 0; d < track.length; d += 3.5) {
      track.tangentAt(d + 1.75, t);
      const rot = Math.atan2(t.x, t.z);
      for (const side of [-1, 1]) {
        track.pointAt(d, side * off, p);
        items.push({ x: p.x, y: 0.6, z: p.z, rotY: rot, sx: 0.16, sy: 1.25, sz: 0.16, color: "#8a6a48" });
        track.pointAt(d + 1.75, side * off, p);
        items.push({ x: p.x, y: 0.95, z: p.z, rotY: rot, sx: 0.07, sy: 0.12, sz: 3.6, color: "#a07c55" });
        items.push({ x: p.x, y: 0.5, z: p.z, rotY: rot, sx: 0.07, sy: 0.12, sz: 3.6, color: "#a07c55" });
      }
    }
    return items;
  }, [track]);

  const bales = useMemo<Item[]>(
    () =>
      scatter(track, 44, { every: 26, minOff: 16, maxOff: 90, perSample: 2, clearance: 14 }).map((p) => ({
        x: p.x, y: height(p.x, p.z) + 0.75, z: p.z, rotY: p.r * 6, sx: 1.5, sy: 0.75, sz: 0.75, color: pick(["#dcc670", "#d2bb62", "#e3cf7e"], p.r2),
      })),
    [track, height],
  );
  const baleGeo = useMemo(() => {
    const c = new THREE.CylinderGeometry(1, 1, 1, 8);
    c.rotateZ(Math.PI / 2);
    return c;
  }, []);

  // celeiros: corpo vermelho + telhado em prisma
  const barns = useMemo(() => scatter(track, 45, { every: 330, minOff: 28, maxOff: 70, perSample: 1, clearance: 24 }), [track]);
  const barnBody = useMemo<Item[]>(() => barns.map((b) => ({ x: b.x, y: height(b.x, b.z) + 2.4, z: b.z, rotY: b.r * 6, sx: 8, sy: 5.4, sz: 12, color: "#b5443a" })), [barns, height]);
  const barnRoof = useMemo<Item[]>(() => barns.map((b) => ({ x: b.x, y: height(b.x, b.z) + 5.1 + 1.7, z: b.z, rotY: b.r * 6, sx: 5.4, sy: 3.4, sz: 12.8, color: "#5b3a34" })), [barns, height]);
  const barnDoor = useMemo<Item[]>(
    () => barns.map((b) => ({ x: b.x + Math.sin(b.r * 6) * 6.02, y: height(b.x, b.z) + 1.7, z: b.z + Math.cos(b.r * 6) * 6.02, rotY: b.r * 6, sx: 3.2, sy: 3.6, sz: 0.1, color: "#f1e9dc" })),
    [barns, height],
  );
  const roofGeo = useMemo(() => {
    const c = new THREE.CylinderGeometry(1, 1, 1, 3);
    c.rotateX(-Math.PI / 2);
    return c;
  }, []);

  return (
    <>
      <Instanced items={leafy.trunks} geometry={g.trunk} material={g.mat} />
      <Instanced items={leafy.blobs} geometry={g.ico} material={g.mat} />
      <Instanced items={rocks} geometry={g.rock} material={g.mat} />
      <Instanced items={fence} geometry={g.box} material={g.mat} />
      <Instanced items={bales} geometry={baleGeo} material={g.mat} />
      <Instanced items={barnBody} geometry={g.box} material={g.mat} />
      <Instanced items={barnRoof} geometry={roofGeo} material={g.mat} />
      <Instanced items={barnDoor} geometry={g.box} material={g.mat} shadow={false} />
    </>
  );
}

// ---------------------------------------------------------------- postes

function StreetLights({ track, night, every, off }: { track: Track; night: boolean; every: number; off: number }) {
  const { poles, arms, heads, pools } = useMemo(() => {
    const poles: Item[] = [];
    const arms: Item[] = [];
    const heads: Item[] = [];
    const pools: Item[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    let side = 1;
    for (let d = 10; d < track.length; d += every) {
      side = -side;
      track.tangentAt(d, t);
      const rot = Math.atan2(t.x, t.z);
      track.pointAt(d, side * off, p);
      poles.push({ x: p.x, y: 3.6, z: p.z, sx: 0.09, sy: 7.2, sz: 0.09, color: "#3d434b" });
      track.pointAt(d, side * (off - 1), p);
      arms.push({ x: p.x, y: 7.1, z: p.z, rotY: rot, sx: 2.1, sy: 0.1, sz: 0.1, color: "#3d434b" });
      track.pointAt(d, side * (off - 2), p);
      heads.push({ x: p.x, y: 7.0, z: p.z, rotY: rot, sx: 0.7, sy: 0.14, sz: 0.3 });
      pools.push({ x: p.x, y: 0.07, z: p.z, sx: 6.5, sy: 1, sz: 6.5 });
    }
    return { poles, arms, heads, pools };
  }, [track, every, off]);
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const cyl = useMemo(() => new THREE.CylinderGeometry(1, 1.4, 1, 6), []);
  const mat = useMemo(() => flat(), []);
  const headMat = useMemo(() => new THREE.MeshBasicMaterial({ color: night ? "#ffe2ae" : "#e9e9e6" }), [night]);
  const poolGeo = useMemo(() => {
    const g = new THREE.CircleGeometry(1, 20);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  // brilho suave (degradê radial) somado ao asfalto
  const poolMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,210,140,1)");
    grad.addColorStop(1, "rgba(255,210,140,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
  }, []);
  return (
    <>
      <Instanced items={poles} geometry={cyl} material={mat} />
      <Instanced items={arms} geometry={box} material={mat} shadow={false} />
      <Instanced items={heads} geometry={box} material={headMat} shadow={false} />
      {night && <Instanced items={pools} geometry={poolGeo} material={poolMat} shadow={false} />}
    </>
  );
}
