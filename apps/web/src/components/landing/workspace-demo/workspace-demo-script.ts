export const TIMELINE = [
  { scene: "split", duration: 3200 },
  { scene: "focus", duration: 2200 },
  { scene: "zoom", duration: 2200 },
  { scene: "review", duration: 2600 },
  { scene: "engineering", duration: 2400 },
  { scene: "command", duration: 2200 },
  { scene: "channel", duration: 2600 },
  { scene: "thread", duration: 2800 },
] as const;

export type Scene = (typeof TIMELINE)[number]["scene"];

export function demoChannel(scene: Scene) {
  if (scene === "engineering" || scene === "command") {
    return "engineering";
  }
  return scene === "channel" || scene === "thread" ? "launch" : null;
}

export const isComplete = (scene: Scene) =>
  scene !== "split" && scene !== "focus";
