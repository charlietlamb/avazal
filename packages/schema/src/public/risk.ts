import { Schema } from "effect";

const RiskLevel = Schema.Literal("read", "inApp", "outward");

export const RISK_LEVELS: Readonly<
  Record<
    typeof RiskLevel.Type,
    { readonly label: string; readonly means: string }
  >
> = {
  read: { label: "Read", means: "changes nothing" },
  inApp: {
    label: "In app",
    means: "changes only Avazal, nothing anyone outside sees",
  },
  outward: {
    label: "Outward",
    means: "reaches people or systems outside Avazal",
  },
};

export const Risk = RiskLevel.annotations({
  identifier: "Risk",
  description: Object.entries(RISK_LEVELS)
    .map(([risk, { means }]) => `${risk} ${means}`)
    .join("; "),
});
export type Risk = typeof Risk.Type;

export const toolHints = (risk: Risk, askFirst: boolean) => ({
  readOnlyHint: risk === "read",
  destructiveHint: risk === "outward" || askFirst,
  idempotentHint: risk === "read",
  openWorldHint: risk === "outward",
});
