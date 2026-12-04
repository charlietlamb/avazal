import { type Concept, tech } from "./bank";
import { DAY } from "./clock";
import { finishDraft, startDraft } from "./draft";
import { openPr } from "./pr";
import { addSession } from "./session";
import type { Spec } from "./spec-types";
import { addThread } from "./threads";
import { advanceTicket, openTicket } from "./ticket";
import type { Built, Org, Out, PrFacts } from "./types";

export const buildItem = (
  org: Org,
  out: Out,
  spec: Spec,
  concept: Concept
): Built => {
  const draft = startDraft(org);
  const ctx = { concept, draft, org };
  const ticket = spec.ticket ? openTicket(ctx, spec.t0) : undefined;
  const prs: PrFacts[] = [];
  for (const [index, evidence] of spec.prEvidence.entries()) {
    prs.push(openPr(ctx, spec, ticket, index, prs.at(-1), evidence));
  }
  if (ticket) {
    advanceTicket(ctx, ticket, prs);
  }
  const end = prs.at(-1)?.mergedAt ?? spec.t0 + 3 * DAY;
  const facts = { end, prs, ticket, t0: spec.t0 };
  const threads = spec.threads.map((thread) => addThread(ctx, facts, thread));
  if (spec.session && prs.length) {
    addSession(ctx, spec.session, org.rng.pick(prs));
  }
  org.history.push({
    itemId: draft.id,
    key: ticket?.key,
    number: prs[0]?.number,
    t: spec.t0,
    title: tech(concept, 0),
    url: prs[0]?.url,
  });
  finishDraft(out, org, draft, spec.category, spec.decoy);
  return { concept, end, prs, threads, ticket, id: draft.id };
};
