import type { Vars } from "./bank";
import type { Rng } from "./prng";
import { MENTIONS } from "./spec";
import type { ThreadEvidence, ThreadSpec } from "./spec-types";
import type { PrFacts, TicketFacts } from "./types";

export interface Facts {
  readonly end: number;
  readonly prs: readonly PrFacts[];
  readonly t0: number;
  readonly ticket?: TicketFacts;
}

export const aim = (
  { prs, ticket }: Facts,
  evidence: ThreadEvidence,
  rng: Rng
): { to: string; vars: Vars } => {
  const pr = prs.length ? rng.pick(prs) : undefined;
  if (evidence === "key" && ticket) {
    return { to: ticket.subject, vars: { key: ticket.key } };
  }
  if (evidence === "url" && ticket && (!pr || rng.chance(0.5))) {
    return { to: ticket.subject, vars: { url: ticket.url } };
  }
  if (evidence === "url" && pr) {
    return { to: pr.subject, vars: { url: pr.url } };
  }
  if ((evidence === "pr-number" || evidence === "caption-number") && pr) {
    return { to: pr.subject, vars: { n: pr.number } };
  }
  return { to: (ticket?.subject ?? pr?.subject) as string, vars: {} };
};

const noun = (evidence: ThreadEvidence) =>
  evidence === "pr-number" ? "pr" : evidence;

export const rootKind = ({ evidence, replyOnly, twoKey }: ThreadSpec) => {
  if (twoKey) {
    return "twokey";
  }
  if (evidence === "none") {
    return "root-vague";
  }
  if (evidence === "caption-number") {
    return "root-caption";
  }
  return MENTIONS.has(evidence) && !replyOnly
    ? `root-${noun(evidence)}`
    : "root-plain";
};

export const replyKinds = (spec: ThreadSpec, rng: Rng) => {
  const kinds: string[] = Array.from({ length: spec.replies }, (_, index) => {
    if (spec.long && index > 4 && rng.chance(0.5)) {
      return "drift";
    }
    return rng.chance(0.3) ? "reply-plain" : "reply-chat";
  });
  if (spec.evidence === "none") {
    kinds[0] = "reply-plain";
  }
  if (spec.replyOnly) {
    kinds[0] = `reply-${noun(spec.evidence)}`;
  }
  if (spec.hedge) {
    kinds[kinds.length - 1] =
      spec.hedge.number === undefined ? "hedge-key" : "hedge-pr";
  }
  return kinds;
};
