export const variants = [
  "flat",
  "hierarchy",
  "collective",
  "online",
  "full-exact",
  "joint",
  "collective-review",
  "collective-always-review",
] as const;

export type Variant = (typeof variants)[number] | "feedback";
