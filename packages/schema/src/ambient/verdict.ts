import { Schema } from "effect";
import { MessageType, Priority } from "./classification";

export const VerdictReason = Schema.Literal(
  "incident",
  "incident_held",
  "over_budget",
  "direct_ask",
  "owner",
  "customer_bug",
  "automated",
  "default"
).annotations({
  identifier: "VerdictReason",
  description:
    "The rule behind a priority: incident (strict urgent rubric), incident_held (an incident that failed the other urgent conditions), over_budget (urgent past the per-sender budget), direct_ask, owner, customer_bug, automated (an app with no relation to you) or default.",
});
export type VerdictReason = typeof VerdictReason.Type;

export const Verdict = Schema.Struct({
  priority: Priority,
  type: MessageType,
  reason: VerdictReason,
});
export type Verdict = typeof Verdict.Type;
