"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";

export type RiderHandle = {
  group: THREE.Group | null;
  /** crank = ângulo do pedivela (rad), wheel = ângulo das rodas (rad) */
  pose: (crank: number, wheel: number) => void;
};

type V3 = [number, number, number];

// ---- medidas (metros). Frente = +Z, cima = +Y.
const WHEEL_R = 0.34;
const REAR: V3 = [0, WHEEL_R, -0.5];
const FRONT: V3 = [0, WHEEL_R, 0.54];
const BB: V3 = [0, 0.3, -0.05]; // movimento central
const SEAT: V3 = [0, 0.86, -0.25];
const HEAD_TOP: V3 = [0, 0.93, 0.36];
const HEAD_BOT: V3 = [0, 0.68, 0.41];
const BAR: V3 = [0, 0.98, 0.43];
const CRANK_R = 0.17;
const HIP_Y = 0.96;
const HIP_Z = -0.21;
const THIGH = 0.42;
const SHIN = 0.44;

const UP = new THREE.Vector3(0, 1, 0);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 6);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vd = new THREE.Vector3();

/** Posiciona um cilindro unitário entre dois pontos. */
function placeBetween(obj: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  vd.subVectors(b, a);
  const len = vd.length();
  obj.position.addVectors(a, b).multiplyScalar(0.5);
  obj.quaternion.setFromUnitVectors(UP, vd.divideScalar(len || 1));
  obj.scale.set(r, len, r);
}

function Tube({ a, b, r, material, geometry = unitCyl }: { a: V3; b: V3; r: number; material: THREE.Material; geometry?: THREE.BufferGeometry }) {
  const t = useMemo(() => {
    const o = new THREE.Object3D();
    placeBetween(o, new THREE.Vector3(...a), new THREE.Vector3(...b), r);
    return { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() };
  }, [a, b, r]);
  return <mesh geometry={geometry} material={material} position={t.p} quaternion={t.q} scale={t.s} castShadow />;
}

const torsoGeo = new THREE.CylinderGeometry(0.16, 0.12, 1, 6);
torsoGeo.scale(1, 1, 0.72);

function Wheel({ at, mats, innerRef }: { at: V3; mats: Mats; innerRef: (g: THREE.Group | null) => void }) {
  return (
    <group position={at} ref={innerRef}>
      <mesh material={mats.tire} rotation-y={Math.PI / 2} castShadow>
        <torusGeometry args={[WHEEL_R - 0.035, 0.035, 5, 16]} />
      </mesh>
      <mesh material={mats.metal} rotation-y={Math.PI / 2}>
        <torusGeometry args={[WHEEL_R - 0.075, 0.012, 4, 16]} />
      </mesh>
      {[0, Math.PI / 3, (2 * Math.PI) / 3].map((r) => (
        <mesh key={r} geometry={unitBox} material={mats.metal} rotation-x={r} scale={[0.01, (WHEEL_R - 0.07) * 2, 0.012]} />
      ))}
      <Tube a={[-0.05, 0, 0]} b={[0.05, 0, 0]} r={0.03} material={mats.dark} />
    </group>
  );
}

type Mats = ReturnType<typeof makeMats>;
function makeMats(color: string, night: boolean) {
  const flat = (c: string, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra });
  const jersey = new THREE.Color(color);
  const frame = jersey.clone().offsetHSL(0.5, -0.1, -0.12); // quadro em cor complementar
  return {
    jersey: flat(color, night ? { emissive: color, emissiveIntensity: 0.3 } : {}),
    helmet: flat("#f3f4f6"),
    shorts: flat("#20242b"),
    skin: flat("#d9a273"),
    shoe: flat("#f1f1f1"),
    tire: flat("#17181b"),
    dark: flat("#2a2e35"),
    metal: flat("#c9ced6"),
    frame: flat(`#${frame.getHexString()}`),
    tail: new THREE.MeshBasicMaterial({ color: night ? "#ff3b30" : "#8a1f1a" }),
    head: new THREE.MeshBasicMaterial({ color: night ? "#fff6d8" : "#d8d8d8" }),
  };
}

/** Ciclista + bike low poly. As pernas seguem os pedais (cinemática inversa de 2 ossos). */
export const Rider = forwardRef<RiderHandle, { color: string; night?: boolean }>(function Rider({ color, night = false }, ref) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const crankG = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([null, null]);
  const thigh = useRef<(THREE.Mesh | null)[]>([null, null]);
  const shin = useRef<(THREE.Mesh | null)[]>([null, null]);
  const foot = useRef<(THREE.Mesh | null)[]>([null, null]);
  const mats = useMemo(() => makeMats(color, night), [color, night]);

  useImperativeHandle(ref, () => ({
    get group() {
      return group.current;
    },
    pose(crank: number, wheel: number) {
      if (crankG.current) crankG.current.rotation.x = crank;
      for (const w of wheels.current) if (w) w.rotation.x = wheel;
      if (body.current) body.current.rotation.z = Math.sin(crank) * 0.03;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 1 : -1;
        const phi = crank + (i === 0 ? 0 : Math.PI);
        const fy = BB[1] - CRANK_R * Math.sin(phi) + 0.05;
        const fz = BB[2] + CRANK_R * Math.cos(phi);
        const dy = fy - HIP_Y;
        const dz = fz - HIP_Z;
        const d = Math.min(THIGH + SHIN - 0.002, Math.hypot(dy, dz));
        const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
        // joelho dobra para a frente
        const ky = HIP_Y + (a * dy) / d + (h * dz) / d;
        const kz = HIP_Z + (a * dz) / d - (h * dy) / d;
        va.set(side * 0.09, HIP_Y, HIP_Z);
        vb.set(side * 0.1, ky, kz);
        if (thigh.current[i]) placeBetween(thigh.current[i]!, va, vb, 0.07);
        va.set(side * 0.1, fy, fz);
        if (shin.current[i]) placeBetween(shin.current[i]!, vb, va, 0.048);
        foot.current[i]?.position.set(side * 0.1, fy - 0.02, fz + 0.05);
      }
    },
  }));

  return (
    <group ref={group}>
      {/* ---------- bike */}
      <Wheel at={REAR} mats={mats} innerRef={(g) => { wheels.current[0] = g; }} />
      <Wheel at={FRONT} mats={mats} innerRef={(g) => { wheels.current[1] = g; }} />
      <Tube a={BB} b={SEAT} r={0.022} material={mats.frame} />
      <Tube a={[0, 0.83, -0.24]} b={HEAD_TOP} r={0.022} material={mats.frame} />
      <Tube a={BB} b={HEAD_BOT} r={0.026} material={mats.frame} />
      <Tube a={HEAD_BOT} b={HEAD_TOP} r={0.026} material={mats.frame} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Tube a={[s * 0.04, BB[1], BB[2]]} b={[s * 0.05, REAR[1], REAR[2]]} r={0.014} material={mats.frame} />
          <Tube a={[s * 0.03, 0.8, -0.24]} b={[s * 0.05, REAR[1], REAR[2]]} r={0.012} material={mats.frame} />
          <Tube a={[s * 0.04, HEAD_BOT[1], HEAD_BOT[2]]} b={[s * 0.05, FRONT[1], FRONT[2]]} r={0.016} material={mats.frame} />
        </group>
      ))}
      <Tube a={SEAT} b={[0, 0.9, -0.26]} r={0.016} material={mats.dark} />
      <mesh geometry={unitBox} material={mats.dark} position={[0, 0.915, -0.27]} scale={[0.13, 0.035, 0.27]} castShadow />
      <Tube a={HEAD_TOP} b={BAR} r={0.018} material={mats.dark} />
      <Tube a={[-0.21, BAR[1], BAR[2]]} b={[0.21, BAR[1], BAR[2]]} r={0.016} material={mats.dark} />
      {[-1, 1].map((s) => (
        <Tube key={s} a={[s * 0.21, BAR[1], BAR[2]]} b={[s * 0.21, BAR[1] - 0.07, BAR[2] + 0.07]} r={0.016} material={mats.dark} />
      ))}
      <mesh geometry={unitBox} material={mats.tail} position={[0, 0.8, -0.29]} scale={[0.04, 0.04, 0.03]} />
      <mesh geometry={unitBox} material={mats.head} position={[0, 0.9, 0.44]} scale={[0.05, 0.04, 0.03]} />

      {/* garrafinha no quadro */}
      <Tube a={[0, 0.43, 0.09]} b={[0, 0.57, 0.2]} r={0.034} material={mats.helmet} />
      <Tube a={[0, 0.57, 0.2]} b={[0, 0.6, 0.225]} r={0.02} material={mats.dark} />
      {/* pedivela + pedais */}
      <group ref={crankG} position={BB}>
        <Tube a={[-0.09, 0, 0]} b={[0.09, 0, 0]} r={0.018} material={mats.metal} />
        <Tube a={[0.045, 0, 0]} b={[0.06, 0, 0]} r={0.085} material={mats.dark} />
        <Tube a={[0.08, 0, 0]} b={[0.08, 0, CRANK_R]} r={0.014} material={mats.metal} />
        <Tube a={[-0.08, 0, 0]} b={[-0.08, 0, -CRANK_R]} r={0.014} material={mats.metal} />
      </group>

      {/* ---------- ciclista */}
      <group ref={body}>
        <Tube a={[0, 0.97, -0.2]} b={[0, 1.27, 0.19]} r={1} material={mats.jersey} geometry={torsoGeo} />
        <mesh geometry={unitBox} material={mats.shorts} position={[0, 0.96, -0.2]} scale={[0.27, 0.15, 0.2]} castShadow />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Tube a={[s * 0.17, 1.24, 0.17]} b={[s * 0.21, 1.08, 0.3]} r={0.05} material={mats.jersey} />
            <Tube a={[s * 0.21, 1.08, 0.3]} b={[s * 0.21, 0.97, 0.46]} r={0.04} material={mats.skin} />
          </group>
        ))}
        <Tube a={[0, 1.27, 0.2]} b={[0, 1.36, 0.27]} r={0.05} material={mats.skin} />
        <mesh material={mats.skin} position={[0, 1.42, 0.31]} castShadow>
          <icosahedronGeometry args={[0.105, 1]} />
        </mesh>
        <mesh material={mats.helmet} position={[0, 1.465, 0.295]} scale={[1, 0.78, 1.28]} castShadow>
          <icosahedronGeometry args={[0.122, 1]} />
        </mesh>
        <mesh geometry={unitBox} material={mats.jersey} position={[0, 1.5, 0.3]} scale={[0.05, 0.06, 0.3]} />
        <mesh geometry={unitBox} material={mats.dark} position={[0, 1.425, 0.405]} scale={[0.17, 0.045, 0.04]} />
        {/* número nas costas e luvas */}
        <mesh geometry={unitBox} material={mats.helmet} position={[0, 1.2, -0.07]} rotation-x={-0.66} scale={[0.17, 0.012, 0.14]} />
        <mesh geometry={unitBox} material={mats.dark} position={[0, 1.207, -0.076]} rotation-x={-0.66} scale={[0.07, 0.012, 0.08]} />
        {[-1, 1].map((sd) => (
          <group key={sd}>
            <mesh material={mats.dark} position={[sd * 0.21, 0.965, 0.47]} scale={[0.045, 0.04, 0.055]}>
              <icosahedronGeometry args={[1, 0]} />
            </mesh>
          </group>
        ))}
      </group>
      {[0, 1].map((i) => (
        <group key={i}>
          <mesh ref={(m) => { thigh.current[i] = m; }} geometry={unitCyl} material={mats.shorts} castShadow />
          <mesh ref={(m) => { shin.current[i] = m; }} geometry={unitCyl} material={mats.skin} castShadow />
          <mesh ref={(m) => { foot.current[i] = m; }} geometry={unitBox} material={mats.shoe} scale={[0.085, 0.07, 0.24]} castShadow />
        </group>
      ))}
    </group>
  );
});
