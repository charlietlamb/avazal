import type { RunScene } from "@/components/dev/chat/scenes/chat-run-scenes";

const AMBIENT_RUNS = {
  running: "working",
  done: "review",
  quoted: "done",
  failed: "failed",
} as const satisfies Readonly<Record<string, RunScene>>;

export type AmbientScene = keyof typeof AMBIENT_RUNS;

export const isAmbientScene = (value: unknown): value is AmbientScene =>
  typeof value === "string" && Object.hasOwn(AMBIENT_RUNS, value);

export const ambientRunScene = (scene: AmbientScene): RunScene =>
  AMBIENT_RUNS[scene];
