export const flatExactMargins = {
  "online-flat": 0,
  "online-flat-m10": 0.1,
  "online-flat-m25": 0.25,
} as const;
export type Hybrid = keyof typeof flatExactMargins;

export const variants = [
  "flat",
  "hierarchy",
  "collective",
  "online",
  "full-exact",
  "joint",
  "collective-review",
  "collective-always-review",
  "online-flat",
  "online-flat-m10",
  "online-flat-m25",
] as const;

export type Variant = (typeof variants)[number] | "feedback";
