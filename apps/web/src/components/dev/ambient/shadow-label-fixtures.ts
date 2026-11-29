import { Probability } from "@avazal/schema/ai/probability";
import type { RelatedLink, ShadowLabel } from "@avazal/schema/ambient/api";
import type { MessageType } from "@avazal/schema/ambient/classification";
import type { LinkId } from "@avazal/schema/ambient/links";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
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
  policyVersion: DEFAULT_AMBIENT_POLICY.version,
  threadId: id,
  at: minutesAgo(minutes),
  matches: [],
  verdict: { priority: "normal", type, reason: "default", owed: null },
  links: [],
  ...extra,
});

const issueLink = (identifier: string, title: string): RelatedLink => ({
  id: `blnk_${identifier}` as LinkId,
  kind: "about",
  basis: "issue_key",
  target: {
    _tag: "LinearIssue",
    id: `lin_${identifier}`,
    url: `https://linear.app/acme/issue/${identifier}`,
    title: `${identifier} ${title}`,
    identifier,
    state: {
      id: "started",
      name: "In Progress",
      type: "started",
      color: "#f2c94c",
    },
    priority: 2,
    assignee: null,
  },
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
    verdict: {
      priority: "attention",
      type: "bug",
      reason: "customer_bug",
      owed: null,
    },
    links: [issueLink("ENG-412", "Checkout fails on saved cards")],
  }),
  label("1795366412.201300", 6, "question", 0.78, {
    links: [issueLink("DATA-88", "Export hangs on big CSVs")],
  }),
  label("1795366305.104100", 11, "request", 0.71, {
    asksActionP: Probability.make(0.88),
    verdict: {
      priority: "attention",
      type: "request",
      reason: "direct_ask",
      owed: "direct",
    },
  }),
  label("1795366190.880200", 17, "other", 0.42),
  label("mmsg_q2", 24, "feature_request", 0.86, {
    message: { source: "mail", conversationId: "19a4f0c2e1b7", id: "mmsg_q2" },
    threadId: "19a4f0c2e1b7",
    verdict: null,
  }),
  label("1795365710.330400", 33, "other", 1, { ...ruled, source: "rule" }),
  label("1795365422.019900", 41, "other", 0, { ...ruled, source: "fallback" }),
];
