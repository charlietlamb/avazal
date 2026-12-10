export const PROMPT = "Can you find what’s still blocking custom domains?";
export const REPLY = [
  "The rollout is clear. CI passed and the last blocker is closed in Linear.",
  "I drafted the update for #launch. Nothing has been sent yet.",
] as const;

export const COMMANDS = [
  { label: "Open #launch", keys: "enter" },
  { label: "New tab", keys: "mod+t" },
  { label: "Focus next pane", keys: "mod+alt+right" },
] as const;

export const STEPS = [
  { kind: "github", label: "Checked the latest deploy" },
  { kind: "linear", label: "Reviewed rollout blockers" },
] as const;

export const TIMELINE = [
  { scene: "split", duration: 1850 },
  { scene: "command", duration: 2200 },
  { scene: "channel", duration: 2400 },
  { scene: "return", duration: 1650 },
  { scene: "sent", duration: 1800 },
  { scene: "checking", duration: 850 },
  { scene: "reviewing", duration: 950 },
  { scene: "reply", duration: 1250 },
  { scene: "draft", duration: 2200 },
] as const;

export type Scene = (typeof TIMELINE)[number]["scene"];
