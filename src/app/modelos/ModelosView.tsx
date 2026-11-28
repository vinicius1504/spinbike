"use client";

import dynamic from "next/dynamic";
import { TopBar } from "@/components/TopBar";

const ModelGallery = dynamic(() => import("@/three/ModelGallery"), { ssr: false });

/** Vitrine dos modelos 3D: dá para ver cada um de perto, girando. */
export function ModelosView() {
  return (
    <main style={{ position: "relative", height: "100vh", minHeight: 480, overflow: "hidden", background: "#cfe7f6" }}>
      <ModelGallery />
      <TopBar overlay />
    </main>
  );
}
