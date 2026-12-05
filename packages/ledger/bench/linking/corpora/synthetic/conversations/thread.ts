import type { FixtureEvent } from "../../../../fixtures/fixture-event";
import type { CorpusRel } from "../../../corpus";
import { MINUTE } from "../clock";
import { slackThread } from "../messaging";
import type { Channel, Person } from "../types";
import type { Kit } from "./kit";
import type { Work } from "./work";

export interface Talk {
  readonly by?: Person;
  readonly text: string;
}

export const converse = (
  kit: Kit,
  channel: Channel,
  start: number,
  talk: readonly Talk[],
  gap: readonly [number, number] = [2, 90]
) => {
  const { rng, people } = kit.org;
  let t = start;
  const messages = talk.map(({ text, by }, index) => {
    t += index === 0 ? 0 : rng.range(gap[0], gap[1]) * MINUTE;
    return { text, t, by: by ?? rng.pick(people) };
  });
  const events = slackThread(kit.org, channel, messages);
  kit.events.push(...events);
  return events;
};

export const attach = (work: Work, events: readonly FixtureEvent[]) => {
  for (const { input } of events) {
    work.record.events.push(input.idempotencyKey);
    work.record.subjects.add(input.subject);
  }
};

const targetOf = (work: Work, at: number) =>
  at > work.openedAt ? work.pr : work.ticket;

export const discuss = (
  kit: Kit,
  work: Work,
  events: readonly FixtureEvent[],
  evidence: string,
  rel: CorpusRel = "discusses"
) => {
  for (const event of events) {
    const target = targetOf(work, Date.parse(event.input.occurredAt));
    kit.links.push({
      evidence,
      rel,
      from: event.input.idempotencyKey,
      to: target.input.subject,
      workItem: work.record.id,
    });
  }
};
