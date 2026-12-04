import { casual, plain, say } from "./bank";
import { DAY, MINUTE } from "./clock";
import { slackThread } from "./messaging";
import type { ThreadSpec } from "./spec-types";
import { aim, type Facts, replyKinds, rootKind } from "./thread-text";
import type { Ctx, Message, Org, Person } from "./types";

export const timeline = (
  org: Org,
  texts: readonly string[],
  start: number,
  by: Person,
  [low, high]: readonly [number, number]
): Message[] => {
  let t = start;
  return texts.map((text, index) => {
    t += index === 0 ? 0 : org.rng.range(low, high) * MINUTE;
    return { text, t, by: index === 0 ? by : org.rng.pick(org.people) };
  });
};

export const addThread = (
  { org, draft, concept }: Ctx,
  facts: Facts,
  spec: ThreadSpec
) => {
  const { rng, templates } = org;
  const target = aim(facts, spec.evidence, rng);
  const other = spec.hedge
    ? (spec.hedge.number ?? spec.hedge.key)
    : spec.twoKey?.key;
  const talk = (kind: string) =>
    casual(
      rng,
      say(templates, rng, kind, {
        ...target.vars,
        other: other ?? "",
        plain: plain(concept, rng),
      })
    );
  const near = spec.evidence === "paraphrase-people";
  const lead = facts.prs[0]?.author ?? facts.ticket?.assignee;
  const insiders = new Set([lead, ...facts.prs.map(({ author }) => author)]);
  const outsiders = org.people.filter((person) => !insiders.has(person));
  const pool = spec.evidence === "paraphrase" ? outsiders : org.people;
  const by = near && lead ? lead : rng.pick(pool);
  const anchor = facts.prs[0]?.openedAt ?? facts.ticket?.createdAt ?? facts.t0;
  const start = near
    ? anchor + rng.range(10, 300) * MINUTE
    : rng.range(facts.t0 + 30 * MINUTE, facts.end + 2 * DAY);
  const texts = [talk(rootKind(spec)), ...replyKinds(spec, rng).map(talk)];
  const [root, ...replies] = timeline(
    org,
    texts,
    start,
    by,
    spec.long ? [30, 600] : [1, 90]
  );
  const files =
    spec.evidence === "caption-number"
      ? [
          {
            name: "capture.mov",
            mimetype: "video/quicktime",
            title: say(templates, rng, "caption", {
              n: target.vars.n as number,
            }),
          },
        ]
      : undefined;
  const messages = [{ ...(root as Message), files }, ...replies];
  const team = org.teams.find(({ domain }) => domain === concept.domain);
  const channel = team && rng.chance(0.8) ? team.channel : org.general;
  const [first] = slackThread(org, channel, messages).map(draft.push);
  draft.link(
    first as never,
    target.to,
    "discusses",
    spec.twoKey ? "key" : spec.evidence
  );
  return messages;
};
