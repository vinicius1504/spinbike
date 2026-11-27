import * as THREE from "three";
import type { TimeOfDay, Track, WorldId } from "./track";

export type HeightFn = (x: number, z: number) => number;

const AMP: Record<WorldId, number> = { cidade: 0, floresta: 7, campo: 11 };

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function noise(x: number, z: number) {
  return (
    Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013 - 0.7) +
    0.5 * Math.sin(x * 0.027 + z * 0.021 + 2.1) +
    0.25 * Math.sin(x * 0.061 - z * 0.047)
  );
}

export function hash(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Relevo: plano perto da pista, morros suaves longe dela. */
export function makeHeight(world: WorldId, track: Track): HeightFn {
  const amp = AMP[world];
  if (amp === 0) return () => 0;
  // a zona plana (20 m) precisa ser maior que um triângulo do chão, senão ele cobre a pista
  return (x, z) => amp * (noise(x, z) * 0.55 + 0.5) * smoothstep(20, 90, track.distanceToRoad(x, z));
}

const GROUND: Record<WorldId, Record<TimeOfDay, string[]>> = {
  cidade: { dia: ["#8c8f93", "#878a8e"], noite: ["#8c8f93", "#878a8e"] },
  floresta: { dia: ["#3f6b35", "#4a7a3c", "#386030", "#457238"], noite: ["#3f6b35", "#4a7a3c", "#386030", "#457238"] },
  campo: { dia: ["#7fae4f", "#8dbb58", "#76a548", "#86b352"], noite: ["#7fae4f", "#8dbb58", "#76a548", "#86b352"] },
};
const WHEAT = ["#d6c46a", "#cdb95e", "#dccb74"];

/** Chão facetado com cor por face (low poly). */
export function buildTerrain(world: WorldId, time: TimeOfDay, height: HeightFn) {
  const seg = world === "cidade" ? 8 : 260; // ~7 m por célula
  let g: THREE.BufferGeometry = new THREE.PlaneGeometry(1800, 1800, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)) - 0.02);
  g = g.toNonIndexed();
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const pal = GROUND[world][time].map((c) => new THREE.Color(c));
  const wheat = WHEAT.map((c) => new THREE.Color(c));
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const h = hash(Math.round(cx), Math.round(cz));
    // plantações em manchas grandes, só no campo e fora da beira da pista
    const field = world === "campo" && cy > 0.5 && Math.sin(cx * 0.012 + 0.5) * Math.sin(cz * 0.015 + 1.7) > 0.25;
    c.copy((field ? wheat : pal)[Math.floor(h * (field ? wheat : pal).length)]);
    c.offsetHSL(0, 0, (h - 0.5) * 0.04 + Math.min(0.05, cy * 0.004));
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
