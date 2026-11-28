"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { rng } from "@/lib/race";
import type { Track } from "./track";

export type Item = { x: number; y: number; z: number; rotY?: number; sx: number; sy: number; sz: number; color?: string };

/** Muitos objetos iguais numa chamada só (árvores, postes, pedras). */
export function Instanced({
  items,
  geometry,
  material,
  shadow = true,
}: {
  items: Item[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromEuler(e.set(0, it.rotY ?? 0, 0));
      m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.sx, it.sy, it.sz));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(it.color ?? "#ffffff"));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);
  if (items.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} frustumCulled={false} castShadow={shadow} receiveShadow={false} />;
}

export const flat = (color = "#ffffff", extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

export const pick = <T,>(arr: T[], r: number) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];

export type Spot = { x: number; z: number; r: number; r2: number };

export type Quality = "auto" | "leve" | "alta";

/** Fração dos objetos de cenário que entram na cena (1 = todos). Definida antes de montar a pista. */
let sceneDensity = 1;
export function setSceneDensity(v: number) {
  sceneDensity = v;
}

/** Espalha pontos dos dois lados da pista, longe do asfalto. */
export function scatter(track: Track, seed: number, o: { every: number; minOff: number; maxOff: number; perSample: number; clearance: number }): Spot[] {
  const rand = rng(seed);
  const out: Spot[] = [];
  const p = new THREE.Vector3();
  for (let d = 0; d < track.length; d += o.every) {
    for (let k = 0; k < o.perSample; k++) {
      const side = rand() < 0.5 ? -1 : 1;
      // mais denso perto da pista
      const off = side * (o.minOff + Math.pow(rand(), 1.6) * (o.maxOff - o.minOff));
      track.pointAt(d + rand() * o.every, off, p);
      const r = rand();
      const r2 = rand();
      if (rand() > sceneDensity) continue;
      if (track.distanceToRoad(p.x, p.z) < o.clearance) continue;
      out.push({ x: p.x, z: p.z, r, r2 });
    }
  }
  return out;
}

/**
 * Monta objetos de várias peças (carro, vaca, banco) num ponto girado.
 * Em cada peça, lx = lateral e lz = ao longo da direção do objeto.
 */
export function partAt(cx: number, cz: number, rot: number, lx: number, y: number, lz: number, sx: number, sy: number, sz: number, color?: string): Item {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  return { x: cx + lx * cos + lz * sin, y, z: cz - lx * sin + lz * cos, rotY: rot, sx, sy, sz, color };
}

/** Geometrias compartilhadas entre os cenários. */
export function makeGeos() {
  const wheel = new THREE.CylinderGeometry(1, 1, 1, 8);
  wheel.rotateZ(Math.PI / 2); // eixo no X
  const prism = new THREE.CylinderGeometry(1, 1, 1, 3);
  prism.rotateX(-Math.PI / 2); // telhado de duas águas ao longo do Z
  return {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
    cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
    trunk: new THREE.CylinderGeometry(0.7, 1, 1, 5),
    cone: new THREE.ConeGeometry(1, 1, 6),
    ico: new THREE.IcosahedronGeometry(1, 0),
    ico1: new THREE.IcosahedronGeometry(1, 1),
    rock: new THREE.DodecahedronGeometry(1, 0),
    wheel,
    prism,
  };
}
