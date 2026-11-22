import { Probability } from "@avazal/schema/ai/probability";
import type { ShadowLabel } from "@avazal/schema/ambient/api";
import {
  AMBIENT_POLICY_VERSION,
  type MessageType,
} from "@avazal/schema/ambient/classification";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";

const minutesAgo = (minutes: number) =>
  new Date(Date.UTC(2026, 10, 22, 15, 0) - minutes * 60_000);

const label = (
  id: string,
  minutes: number,
  type: MessageType,
  typeP: number,
  extra: Partial<ShadowLabel> = {}
): ShadowLabel => ({
  message: { source: "chat", conversationId: "chcv_support", id },
  type,
  typeP: Probability.make(typeP),
  incidentP: Probability.make(0.04),
  asksActionP: Probability.make(0.2),
  source: "jev",
  model: "jev-1.13.0",
  policyVersion: AMBIENT_POLICY_VERSION,
  threadId: id,
  at: minutesAgo(minutes),
  matches: [],
  ...extra,
});

const ruled = {
  incidentP: undefined,
  asksActionP: undefined,
  model: undefined,
} as const;

export const SAMPLE_LABELS: readonly ShadowLabel[] = [
  label("1795366528.936000", 2, "bug", 0.93, {
    incidentP: Probability.make(0.81),
    asksActionP: Probability.make(0.44),
    matches: [{ id: "trg_checkout" as TriggerId, name: "Checkout bugs" }],
  }),
  label("1795366412.201300", 6, "question", 0.78),
  label("1795366305.104100", 11, "request", 0.71, {
    asksActionP: Probability.make(0.88),
  }),
  label("1795366190.880200", 17, "other", 0.42),
  label("mmsg_q2", 24, "feature_request", 0.86, {
    message: { source: "mail", conversationId: "19a4f0c2e1b7", id: "mmsg_q2" },
    threadId: "19a4f0c2e1b7",
  }),
  label("1795365710.330400", 33, "other", 1, { ...ruled, source: "rule" }),
  label("1795365422.019900", 41, "other", 0, { ...ruled, source: "fallback" }),
];
