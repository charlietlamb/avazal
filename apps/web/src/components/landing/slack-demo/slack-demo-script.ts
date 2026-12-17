export const TIMELINE = [
  { scene: "ready", duration: 4400 },
  { scene: "asked", duration: 1400 },
  { scene: "checking", duration: 950 },
  { scene: "reviewing", duration: 1250 },
  { scene: "answering", duration: 1150 },
  { scene: "ready", duration: 2900 },
  { scene: "triggered", duration: 4200 },
] as const;

export type Scene = (typeof TIMELINE)[number]["scene"];

export const CHECKS = [
  {
    kind: "github",
    name: "GitHub",
    pending: "Checking the deploy",
    done: "Deploy passed",
  },
  {
    kind: "linear",
    name: "Linear",
    pending: "Reviewing launch blockers",
    done: "No open blockers",
  },
] as const;
