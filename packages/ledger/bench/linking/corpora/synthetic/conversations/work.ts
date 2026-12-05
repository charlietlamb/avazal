import type { FixtureEvent } from "../../../../fixtures/fixture-event";
import { HOUR } from "../clock";
import { linearEvent, prEvent, prSubject } from "../providers";
import type { Person } from "../types";
import { type ItemRecord, type Kit, say } from "./kit";
import { type Concept, phrase, titleOf } from "./lexicon";

export interface Work {
  readonly concept: Concept;
  readonly key: string;
  readonly number: number;
  readonly openedAt: number;
  readonly owner: Person;
  readonly pr: FixtureEvent;
  readonly record: ItemRecord;
  readonly ticket: FixtureEvent;
  readonly title: string;
}

type Vary = "qual" | "verb";

export const takeConcept = (kit: Kit): Concept => {
  const concept = kit.pool.shift();
  if (!concept) {
    throw new Error("concept pool exhausted");
  }
  return concept;
};

export const takeSibling = (kit: Kit, base: Concept, vary: Vary): Concept => {
  const found = kit.pool.findIndex(
    (candidate) =>
      candidate.object === base.object &&
      (vary === "qual"
        ? candidate.verb === base.verb && candidate.qual !== base.qual
        : candidate.qual === base.qual && candidate.verb !== base.verb)
  );
  const [sibling] = kit.pool.splice(found, 1);
  if (!sibling) {
    throw new Error("no sibling concept left");
  }
  return sibling;
};

export const makeWork = (
  kit: Kit,
  concept: Concept,
  t0: number,
  category: string,
  decoyKind?: string
): Work => {
  const { org } = kit;
  const { rng } = org;
  const code = kit.config.lexicon.codes[org.index] as string;
  const key = `${code}-${100 + kit.items.length * 7 + rng.int(7)}`;
  const [creator, owner] = rng.shuffle(org.people) as [Person, Person];
  const title = titleOf(concept);
  const ticket = linearEvent(org, {
    key,
    title,
    actor: creator,
    assignee: owner,
    creator,
    kind: "created",
    state: "Todo",
    t: t0,
    text: say(kit, "ticket-desc", {
      title,
      plain: phrase(rng, concept, ["verb", "object", "qual"]),
    }),
  });
  kit.prNumber.value += rng.range(1, 9);
  const number = kit.prNumber.value;
  const repo = rng.pick(org.repos);
  const openedAt = t0 + rng.range(2, 30) * HOUR;
  const pr = prEvent(org, {
    number,
    repo,
    title,
    author: owner,
    body: say(kit, "pr-body", { key, title }),
    branch: `${owner.first}/${key.toLowerCase()}`,
    kind: "opened",
    t: openedAt,
  });
  kit.events.push(ticket, pr);
  const record: ItemRecord = {
    category,
    ...(decoyKind === undefined ? {} : { decoyKind }),
    id: `${org.slug}-work-${kit.items.length + 1}`,
    events: [ticket.input.idempotencyKey, pr.input.idempotencyKey],
    subjects: new Set([ticket.input.subject, prSubject(repo, number)]),
  };
  kit.items.push(record);
  kit.links.push({
    from: pr.input.idempotencyKey,
    to: ticket.input.subject,
    rel: "implements",
    workItem: record.id,
    evidence: "closing-word",
  });
  return { concept, key, number, openedAt, owner, pr, record, ticket, title };
};
