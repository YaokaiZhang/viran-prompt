"use client";
import type { RefObject } from "react";
import { View } from "@react-three/drei";
import { SceneOpening, SceneCliff, SceneLoan, SceneCap, SceneCascade } from "./scenes";

const SCENES = { opening: SceneOpening, cliff: SceneCliff, loan: SceneLoan, cap: SceneCap, cascade: SceneCascade };
export type SceneKey = keyof typeof SCENES;

/** A chapter's window into the shared story canvas. */
export default function ViewHost({ scene, active, t0, phone, pins }: { scene: SceneKey; active: boolean; t0: number; phone: boolean; pins: RefObject<HTMLDivElement | null>[] }) {
  const S = SCENES[scene];
  return (
    <View className="absolute inset-0">
      <S active={active} t0={t0} phone={phone} pins={pins} />
    </View>
  );
}
