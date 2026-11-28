"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { Dog } from "./Dog";
import { Rider, type RiderHandle } from "./Rider";

function Stage() {
  const refs = useRef<(RiderHandle | null)[]>([]);
  const spin = useRef<THREE.Group>(null);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((h) => h?.pose(t * 6, t * 8));
    // a câmera dá a volta devagar
    const a = t * 0.35;
    camera.position.set(Math.sin(a) * 5.2, 1.6, Math.cos(a) * 5.2);
    camera.lookAt(0, 0.6, 0);
  });
  return (
    <group ref={spin}>
      <group position={[-1.7, 0, 0]}>
        <Dog ref={(h) => { refs.current[0] = h; }} kind="salsicha" />
      </group>
      <group position={[0, 0, 0]}>
        <Dog ref={(h) => { refs.current[1] = h; }} kind="pitmonster" />
      </group>
      <group position={[1.9, 0, 0]}>
        <Rider ref={(h) => { refs.current[2] = h; }} color="#c8f031" />
      </group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[6, 40]} />
        <meshLambertMaterial color="#7fae4f" />
      </mesh>
    </group>
  );
}

export default function ModelGallery() {
  return (
    <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 40, near: 0.1, far: 100, position: [0, 1.6, 5.2] }} style={{ position: "absolute", inset: 0 }}>
      <color attach="background" args={["#cfe7f6"]} />
      <hemisphereLight args={["#dcecff", "#8a8f6c", 1.35]} />
      <directionalLight position={[4, 8, 5]} intensity={2.6} color="#fff1d6" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
      <Stage />
    </Canvas>
  );
}
