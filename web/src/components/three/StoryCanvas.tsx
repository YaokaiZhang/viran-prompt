"use client";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { View } from "@react-three/drei";
import { stage } from "@/lib/stage";

/** Clears the whole canvas before the views paint into their scissor boxes. */
function Clearer() {
  useFrame(({ gl }) => {
    gl.setScissorTest(false);
    gl.setViewport(0, 0, gl.domElement.width / gl.getPixelRatio(), gl.domElement.height / gl.getPixelRatio());
    gl.clear(true, true, true);
  }, -1);
  return null;
}

/** One fixed WebGL canvas for the whole story; every chapter's 3D visual is a drei <View> into it. */
export default function StoryCanvas() {
  const [on, setOn] = useState(stage.get() > 0);
  const [phone] = useState(() => window.matchMedia("(max-width: 1023px)").matches);
  useEffect(() => stage.sub(() => setOn(stage.get() > 0)), []);
  return (
    <Canvas
      style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }}
      dpr={[1, phone ? 1.5 : 2]}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, powerPreference: "high-performance" }}
      frameloop={on ? "always" : "never"}
      eventSource={undefined}
      aria-hidden="true"
    >
      <Clearer />
      <View.Port />
    </Canvas>
  );
}
