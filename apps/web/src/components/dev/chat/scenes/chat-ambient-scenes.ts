import type { RunScene } from "@/components/dev/chat/scenes/chat-run-scenes";

const AMBIENT_RUNS = {
  link: null,
  running: "working",
  done: "review",
  failed: "failed",
} as const satisfies Readonly<Record<string, RunScene | null>>;

export type AmbientScene = keyof typeof AMBIENT_RUNS;

export const isAmbientScene = (value: unknown): value is AmbientScene =>
  typeof value === "string" && Object.hasOwn(AMBIENT_RUNS, value);

export const ambientRunScene = (scene: AmbientScene): RunScene | null =>
  AMBIENT_RUNS[scene];
