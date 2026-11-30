import { Schema } from "effect";
import { MessageType, Priority } from "./classification";

export const VerdictReason = Schema.Literal(
  "incident",
  "incident_held",
  "over_budget",
  "direct_ask",
  "thread_ask",
  "customer_ask",
  "owner",
  "customer_bug",
  "automated",
  "default"
).annotations({
  identifier: "VerdictReason",
  description:
    "The rule behind a priority: incident (strict urgent rubric), incident_held (an incident that failed the other urgent conditions), over_budget (urgent past the per-sender budget), direct_ask, thread_ask (asked in a thread you follow), customer_ask (a customer waiting on the team), owner, customer_bug, automated (an app with no relation to you) or default.",
});
export type VerdictReason = typeof VerdictReason.Type;

export const Owed = Schema.Literal("direct", "thread", "customer");
export type Owed = typeof Owed.Type;

export const Verdict = Schema.Struct({
  priority: Priority,
  type: MessageType,
  reason: VerdictReason,
  owed: Schema.optionalWith(Schema.NullOr(Owed), { default: () => null }),
});
export type Verdict = typeof Verdict.Type;
