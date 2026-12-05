import { HOUR } from "../clock";
import { prEvent } from "../providers";
import { type Kit, say, sayPlain } from "./kit";
import { phrase } from "./lexicon";
import { attach, converse } from "./thread";
import { makeWork, takeConcept } from "./work";

const ALL = ["verb", "object", "qual"] as const;
const BUNDLE = 3;

export const releaseUnit = (kit: Kit, t: number) => {
  const { org } = kit;
  const { rng } = org;
  const works = Array.from({ length: BUNDLE }, (_, index) =>
    makeWork(
      kit,
      takeConcept(kit),
      t + index * rng.range(2, 20) * HOUR,
      "release/bundled"
    )
  );
  const repo = rng.pick(org.repos);
  kit.prNumber.value += rng.range(1, 9);
  const number = kit.prNumber.value;
  const byNumber = rng.chance(0.6);
  const lines = works
    .map(
      ({ number: item, title }) => `- ${byNumber ? `#${item} ` : ""}${title}`
    )
    .join("\n");
  const releaseAt =
    Math.max(...works.map(({ openedAt }) => openedAt)) +
    rng.range(6, 48) * HOUR;
  const release = prEvent(org, {
    number,
    repo,
    title: sayPlain(kit, "rl-title", { n: number }),
    author: rng.pick(org.people),
    body: sayPlain(kit, "rl-pr-body", { lines }),
    branch: `release/${number}`,
    kind: "opened",
    t: releaseAt,
  });
  kit.events.push(release);
  const [root, reply] = converse(
    kit,
    rng.pick(kit.channels),
    releaseAt + rng.range(1, 6) * HOUR,
    [
      {
        text: say(kit, "rl-root", {
          list: works
            .map(({ concept }) => phrase(rng, concept, ALL))
            .join("; "),
        }),
      },
      { text: say(kit, "rl-reply") },
    ]
  );
  for (const [from, evidence] of [
    [release, "release-pr-body"],
    [root, "release-announcement"],
  ] as const) {
    if (!from) {
      continue;
    }
    kit.shared.push({
      kind: "deploy",
      orgId: org.id,
      split: kit.config.split,
      subject: from.input.subject,
      events: [from.input.idempotencyKey],
      items: works.map(({ record }) => record.id),
    });
    for (const work of works) {
      kit.links.push({
        evidence,
        from: from.input.idempotencyKey,
        rel: "touches",
        to: work.pr.input.subject,
        workItem: work.record.id,
      });
    }
  }
  for (const work of works) {
    attach(
      work,
      [root, reply].filter((event) => event !== undefined)
    );
  }
};
