import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { CorpusLink } from "../../corpus";
import type { Draft, Org, Out } from "./types";

export const startDraft = (org: Org): Draft => {
  const events: FixtureEvent[] = [];
  const links: CorpusLink[] = [];
  const id = `${org.id}/w${org.counter.value++}`;
  return {
    events,
    id,
    links,
    push: (event) => {
      events.push(event);
      return event;
    },
    link: (from, to, rel, evidence) =>
      links.push({
        evidence,
        rel,
        to,
        from: from.input.idempotencyKey,
        workItem: id,
      }),
  };
};

export const finishDraft = (
  out: Out,
  org: Org,
  draft: Draft,
  category: string,
  decoy: boolean
) => {
  out.events.push(...draft.events);
  out.links.push(...draft.links);
  out.items.push({
    category,
    decoy,
    id: draft.id,
    orgId: org.id,
    split: org.split,
    events: draft.events.map(({ input }) => input.idempotencyKey),
    subjects: [...new Set(draft.events.map(({ input }) => input.subject))],
  });
};
