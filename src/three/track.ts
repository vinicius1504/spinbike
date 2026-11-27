import * as THREE from "three";

export type WorldId = "cidade" | "floresta" | "campo";
export type TimeOfDay = "dia" | "noite";

export const WORLDS: Record<WorldId, { label: string; text: string }> = {
  cidade: { label: "Cidade", text: "Avenidas entre prédios, postes acesos à noite." },
  floresta: { label: "Floresta", text: "Estrada sinuosa no meio das árvores." },
  campo: { label: "Campo aberto", text: "Retas longas, morros e cercas." },
};

export const ROAD_HALF_WIDTH = 5;
export const LANE_WIDTH = 1.6;

/** Pontos de controle (x, z) de cada pista fechada. Desenhadas à mão, em metros. */
const SHAPES: Record<WorldId, [number, number][]> = {
  // retângulo de quarteirões com cantos arredondados
  cidade: [
    [-220, -140], [0, -150], [220, -140], [240, -60], [235, 60], [220, 140],
    [60, 150], [0, 90], [-60, 150], [-220, 140], [-240, 0],
  ],
  // sinuosa
  floresta: [
    [-200, -60], [-120, -170], [0, -120], [90, -190], [210, -110], [180, 10],
    [240, 120], [120, 190], [20, 110], [-80, 190], [-210, 120], [-150, 30],
  ],
  // grande e aberta
  campo: [
    [-320, -80], [-150, -200], [80, -180], [300, -150], [360, 20], [260, 170],
    [40, 200], [-180, 160], [-340, 90],
  ],
};

export class Track {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  /** amostras igualmente espaçadas para colocar cenário sem invadir a pista */
  readonly samples: THREE.Vector3[];

  constructor(world: WorldId) {
    const pts = SHAPES[world].map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
    this.length = this.curve.getLength();
    this.samples = this.curve.getSpacedPoints(Math.ceil(this.length / 4));
  }

  /** Posição na pista para uma distância percorrida (dá voltas) e um deslocamento lateral. */
  pointAt(distanceM: number, lateral = 0, out = new THREE.Vector3()) {
    const u = (((distanceM % this.length) + this.length) % this.length) / this.length;
    this.curve.getPointAt(u, out);
    if (lateral !== 0) {
      const t = this.curve.getTangentAt(u);
      out.x += -t.z * lateral;
      out.z += t.x * lateral;
    }
    return out;
  }

  tangentAt(distanceM: number, out = new THREE.Vector3()) {
    const u = (((distanceM % this.length) + this.length) % this.length) / this.length;
    return out.copy(this.curve.getTangentAt(u));
  }

  /** Distância horizontal até o eixo da pista (aproximada pelas amostras). */
  distanceToRoad(x: number, z: number) {
    let best = Infinity;
    for (const p of this.samples) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  /** Faixa ao longo da pista entre dois deslocamentos laterais (asfalto, calçada, linha). */
  strip(offA: number, offB: number, y = 0.02, step = 2) {
    const segments = Math.ceil(this.length / step);
    const pos: number[] = [];
    const nor: number[] = [];
    const idx: number[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const u = (i / segments) % 1;
      this.curve.getPointAt(u, p);
      t.copy(this.curve.getTangentAt(u));
      const nx = -t.z;
      const nz = t.x;
      pos.push(p.x + nx * offA, y, p.z + nz * offA, p.x + nx * offB, y, p.z + nz * offB);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < segments) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); // face da frente para cima
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }
}
