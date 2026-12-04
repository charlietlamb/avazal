export const variants = [
  "flat",
  "hierarchy",
  "collective",
  "online",
  "full-exact",
  "joint",
  "collective-review",
] as const;

export type Variant = (typeof variants)[number] | "feedback";
