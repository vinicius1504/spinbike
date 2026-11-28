"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import type { RiderHandle } from "./Rider";

type V3 = [number, number, number];

type Spec = {
  scale: number;
  len: number; chestR: number; waistR: number; wide: number;
  leg: number; legR: number; pawR: number;
  neckR: number; neck: V3;
  head: V3; skull: V3;
  snoutLen: number; snoutBack: number; snoutFront: number; snoutY: number;
  tailLen: number; tailR: number; tailUp: number;
  stride: number; amp: number; bob: number;
  coat: string; coat2: string; mark: string; paw: string; toes: string;
  nose: string; ear: string; eye: string; collar: string;
};

/** Frente = +Z. Medidas em metros, antes da escala. */
const SPEC: Record<"salsicha" | "pitmonster", Spec> = {
  // Jacan: salsicha preto e caramelo
  salsicha: {
    scale: 1.7,
    len: 0.8, chestR: 0.118, waistR: 0.1, wide: 0.95,
    leg: 0.12, legR: 0.036, pawR: 0.045,
    neckR: 0.085, neck: [0, 0.045, 0.43],
    head: [0, 0.095, 0.52], skull: [0.088, 0.082, 0.105],
    snoutLen: 0.17, snoutBack: 0.05, snoutFront: 0.032, snoutY: -0.022,
    tailLen: 0.34, tailR: 0.022, tailUp: 0.55,
    stride: 2.8, amp: 1.0, bob: 0.025,
    coat: "#1d1d20", coat2: "#26262b", mark: "#b9743a", paw: "#b9743a", toes: "#a5652f",
    nose: "#0c0c0e", ear: "#17171a", eye: "#0c0c0e", collar: "#3d8fd9",
  },
  // Zarah: pit monster chocolate, nariz marrom, dedos brancos
  pitmonster: {
    scale: 1.3,
    len: 0.78, chestR: 0.25, waistR: 0.17, wide: 1,
    leg: 0.36, legR: 0.068, pawR: 0.085,
    neckR: 0.19, neck: [0, 0.09, 0.42],
    head: [0, 0.2, 0.6], skull: [0.2, 0.17, 0.19],
    snoutLen: 0.15, snoutBack: 0.115, snoutFront: 0.098, snoutY: -0.04,
    tailLen: 0.36, tailR: 0.032, tailUp: 0.15,
    stride: 1.8, amp: 0.8, bob: 0.05,
    coat: "#b07a52", coat2: "#bd8860", mark: "#bd8860", paw: "#b07a52", toes: "#f4eee5",
    nose: "#8f5f4c", ear: "#a06c47", eye: "#3a2416", collar: "#d2362f",
  },
};

const ico = new THREE.IcosahedronGeometry(1, 1);
const box = new THREE.BoxGeometry(1, 1, 1);

/** Cilindro deitado no eixo Z (frente = raio `front`). */
function tubeZ(front: number, back: number, len: number, seg = 8) {
  const g = new THREE.CylinderGeometry(front, back, len, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

export const Dog = forwardRef<RiderHandle, { kind: "salsicha" | "pitmonster" }>(function Dog({ kind }, ref) {
  const s = SPEC[kind];
  const pit = kind === "pitmonster";
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const headG = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const ears = useRef<(THREE.Group | null)[]>([]);
  const baseY = s.leg + s.waistR;

  const m = useMemo(() => {
    const flat = (c: string) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    return {
      coat: flat(s.coat), coat2: flat(s.coat2), mark: flat(s.mark), paw: flat(s.paw), toes: flat(s.toes),
      nose: flat(s.nose), ear: flat(s.ear), eye: flat(s.eye), collar: flat(s.collar),
      tongue: flat("#f08a9b"), tag: flat("#f2c94c"), white: flat("#f4f1ea"),
    };
  }, [s]);

  const geo = useMemo(
    () => ({
      torso: tubeZ(s.chestR, s.waistR, s.len, 9),
      snout: tubeZ(s.snoutFront, s.snoutBack, s.snoutLen, 7),
      tail: tubeZ(s.tailR, s.tailR * 0.25, s.tailLen, 5),
      legUp: new THREE.CylinderGeometry(s.legR * 1.25, s.legR, 1, 7),
      legLow: new THREE.CylinderGeometry(s.legR, s.legR * 0.85, 1, 7),
      collar: tubeZ(s.neckR * 1.04, s.neckR * 1.04, 0.045, 10),
    }),
    [s],
  );

  useImperativeHandle(ref, () => ({
    get group() {
      return group.current;
    },
    pose(crank: number) {
      const ph = crank * s.stride;
      // galope: dianteiras e traseiras em oposição, esquerda/direita levemente defasadas
      legs.current.forEach((l, i) => {
        if (l) l.rotation.x = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * s.amp;
      });
      if (body.current) {
        body.current.position.y = baseY + Math.abs(Math.sin(ph)) * s.bob;
        body.current.rotation.x = Math.sin(ph) * 0.05;
      }
      if (headG.current) headG.current.rotation.x = -0.08 + Math.sin(ph + 0.8) * 0.06;
      if (tail.current) tail.current.rotation.y = Math.sin(ph * 1.6) * 0.7;
      ears.current.forEach((e, i) => {
        if (e) e.rotation.z = (i === 0 ? -1 : 1) * (pit ? 0.05 : 0.1 + Math.abs(Math.sin(ph)) * 0.6);
      });
    },
  }));

  const legX = s.chestR * s.wide * (pit ? 0.72 : 0.62);
  const legZ = s.len * 0.37;
  const upLen = s.leg * (pit ? 0.55 : 0.5);
  const lowLen = s.leg - upLen;
  const [sx, sy, sz] = s.skull;

  return (
    <group ref={group}>
      {/* um pouco maiores que o real, para dar leitura na TV */}
      <group scale={s.scale}>
        <group ref={body} position-y={baseY}>
          {/* tronco, peito e garupa */}
          <mesh geometry={geo.torso} material={m.coat} scale={[s.wide, 1, 1]} castShadow />
          <mesh geometry={ico} material={m.coat} position={[0, pit ? 0.01 : 0, s.len * 0.4]} scale={[s.chestR * s.wide * 1.06, s.chestR * 1.05, s.chestR * 1.05]} castShadow />
          <mesh geometry={ico} material={m.coat} position={[0, pit ? 0.03 : 0.005, -s.len * 0.44]} scale={[s.waistR * s.wide * (pit ? 1.25 : 1.06), s.waistR * (pit ? 1.2 : 1.05), s.waistR * 1.2]} castShadow />
          {pit ? (
            <>
              {/* ombros e coxas musculosos */}
              {[-1, 1].map((sd) => (
                <group key={sd}>
                  <mesh geometry={ico} material={m.coat2} position={[sd * s.chestR * 0.72, 0.03, s.len * 0.3]} scale={[0.13, 0.19, 0.17]} />
                  <mesh geometry={ico} material={m.coat2} position={[sd * s.waistR * 0.85, 0, -s.len * 0.38]} scale={[0.12, 0.19, 0.17]} />
                </group>
              ))}
              <mesh geometry={ico} material={m.coat2} position={[0, -s.chestR * 0.45, s.len * 0.47]} scale={[0.15, 0.13, 0.09]} />
            </>
          ) : (
            <>
              {/* peito caramelo e faixa clara da barriga */}
              <mesh geometry={ico} material={m.mark} position={[0, -s.chestR * 0.35, s.len * 0.47]} scale={[0.085, 0.075, 0.06]} />
              <mesh geometry={box} material={m.mark} position={[0, -s.waistR * 0.93, -0.02]} scale={[s.waistR * 0.9, 0.02, s.len * 0.62]} />
              <mesh geometry={ico} material={m.mark} position={[0, -0.02, -s.len * 0.55]} scale={[0.04, 0.045, 0.03]} />
            </>
          )}

          {/* pescoço + coleira */}
          <mesh geometry={ico} material={m.coat} position={s.neck} scale={[s.neckR, s.neckR * 1.05, s.neckR * 1.15]} />
          <group position={[s.neck[0], s.neck[1] + (pit ? 0.03 : 0.02), s.neck[2] + (pit ? 0.06 : 0.03)]} rotation-x={-0.5}>
            <mesh geometry={geo.collar} material={m.collar} />
            <mesh geometry={ico} material={m.tag} position={[0, -s.neckR * 1.1, 0.02]} scale={[0.022, 0.028, 0.008]} />
          </group>

          {/* cabeça */}
          <group ref={headG} position={s.head}>
            <mesh geometry={ico} material={m.coat} scale={s.skull} castShadow />
            {pit && (
              <>
                {[-1, 1].map((sd) => (
                  <mesh key={sd} geometry={ico} material={m.coat2} position={[sd * sx * 0.72, -sy * 0.28, sz * 0.25]} scale={[0.1, 0.1, 0.11]} />
                ))}
                {/* testa larga com sulco */}
                <mesh geometry={box} material={m.ear} position={[0, sy * 0.72, sz * 0.5]} scale={[0.012, 0.05, 0.12]} />
              </>
            )}
            {/* focinho */}
            <group position={[0, s.snoutY, sz * 0.75 + s.snoutLen / 2]}>
              <mesh geometry={geo.snout} material={pit ? m.coat2 : m.mark} scale={[pit ? 1.12 : 1, pit ? 0.8 : 0.9, 1]} />
              {!pit && <mesh geometry={box} material={m.coat} position={[0, s.snoutBack * 0.6, -0.03]} rotation-x={0.11} scale={[s.snoutBack * 0.9, 0.028, s.snoutLen * 0.7]} />}
              <mesh geometry={ico} material={m.nose} position={[0, pit ? 0.02 : 0.012, s.snoutLen / 2]} scale={pit ? [0.05, 0.035, 0.03] : [0.024, 0.02, 0.02]} />
              {pit && (
                <>
                  {/* beiços caídos */}
                  {[-1, 1].map((sd) => (
                    <mesh key={sd} geometry={ico} material={m.coat2} position={[sd * 0.075, -0.045, 0.02]} scale={[0.05, 0.055, 0.08]} />
                  ))}
                </>
              )}
              <mesh geometry={box} material={m.tongue} position={[0, -(pit ? 0.085 : 0.04), s.snoutLen * 0.28]} rotation-x={0.35} scale={[pit ? 0.06 : 0.026, 0.012, pit ? 0.1 : 0.07]} />
            </group>
            {/* olhos, sobrancelhas e orelhas */}
            {[-1, 1].map((sd, i) => (
              <group key={sd}>
                <mesh geometry={ico} material={m.eye} position={[sd * sx * 0.52, sy * 0.22, sz * 0.78]} scale={pit ? 0.022 : 0.014} />
                {!pit && <mesh geometry={ico} material={m.mark} position={[sd * sx * 0.5, sy * 0.52, sz * 0.72]} scale={[0.014, 0.012, 0.01]} />}
                {!pit && <mesh geometry={ico} material={m.mark} position={[sd * sx * 0.78, -sy * 0.35, sz * 0.45]} scale={[0.03, 0.035, 0.04]} />}
                <group ref={(e) => { ears.current[i] = e; }} position={[sd * sx * (pit ? 0.8 : 0.86), sy * (pit ? 0.72 : 0.5), -sz * (pit ? 0.2 : 0.1)]}>
                  {pit ? (
                    // orelha pequena dobrada para a frente
                    <group rotation={[0.5, 0, sd * -0.5]}>
                      <mesh geometry={box} material={m.ear} position={[sd * 0.03, 0.01, 0.03]} scale={[0.075, 0.02, 0.085]} />
                      <mesh geometry={box} material={m.ear} position={[sd * 0.035, -0.02, 0.075]} rotation-x={0.9} scale={[0.065, 0.018, 0.05]} />
                    </group>
                  ) : (
                    // orelhão comprido e caído
                    <>
                      <mesh geometry={ico} material={m.ear} position={[sd * 0.012, -0.07, -0.005]} scale={[0.014, 0.085, 0.058]} />
                      <mesh geometry={ico} material={m.ear} position={[sd * 0.014, -0.15, 0.005]} scale={[0.012, 0.045, 0.048]} />
                    </>
                  )}
                </group>
              </group>
            ))}
          </group>

          {/* rabo */}
          <group ref={tail} position={[0, s.waistR * (pit ? 0.75 : 0.55), -s.len / 2 - s.waistR * 0.5]}>
            <mesh geometry={geo.tail} material={m.coat} position={[0, Math.sin(s.tailUp) * s.tailLen * 0.5, -Math.cos(s.tailUp) * s.tailLen * 0.5]} rotation-x={s.tailUp} />
          </group>
        </group>

        {/* pernas: pivô no ombro/quadril, duas seções + pata */}
        {[
          [-legX, legZ], [legX, legZ], [-legX, -legZ], [legX, -legZ],
        ].map(([x, z], i) => (
          <group key={i} ref={(l) => { legs.current[i] = l; }} position={[x, s.leg + 0.02, z]}>
            <mesh geometry={geo.legUp} material={m.coat} position-y={-upLen / 2} scale={[1, upLen + 0.04, 1]} castShadow />
            <mesh geometry={geo.legLow} material={m.paw} position-y={-upLen - lowLen / 2} scale={[1, lowLen, 1]} castShadow />
            <mesh geometry={ico} material={m.paw} position={[0, -s.leg + s.pawR * 0.35, s.pawR * 0.35]} scale={[s.pawR, s.pawR * 0.55, s.pawR * 1.3]} />
            <mesh geometry={ico} material={m.toes} position={[0, -s.leg + s.pawR * 0.3, s.pawR * 1.15]} scale={[s.pawR * 0.9, s.pawR * 0.42, s.pawR * 0.55]} />
          </group>
        ))}
      </group>
    </group>
  );
});
