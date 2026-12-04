import { say } from "./bank";
import { HOUR, MINUTE, WEEK, WINDOW_START } from "./clock";
import { deployEvent, slackThread } from "./messaging";
import { fresh } from "./orgs";
import type { Org, Out, Recent, Shipped } from "./types";

export const addStandups = (org: Org, out: Out) => {
  const { rng, templates } = org;
  const weeks = new Map<number, Recent[]>();
  for (const entry of org.history.filter(({ key }) => key)) {
    const week = Math.floor((entry.t - WINDOW_START) / WEEK);
    weeks.set(week, [...(weeks.get(week) ?? []), entry]);
  }
  for (const [week, entries] of weeks) {
    if (entries.length < 3) {
      continue;
    }
    const by = rng.pick(org.people);
    const picked = rng.shuffle(entries).slice(0, rng.range(3, 5));
    const text = [
      say(templates, rng, "standup-head", { name: by.first }),
      ...picked.map(({ key, title }) => `- ${key} ${title}`),
    ].join("\n");
    const [post] = slackThread(org, org.standup, [
      {
        by,
        text,
        t: WINDOW_START + week * WEEK + 9 * HOUR + rng.range(0, 60) * MINUTE,
      },
    ]);
    if (!post) {
      continue;
    }
    out.events.push(post);
    for (const { itemId, key } of picked) {
      out.links.push({
        evidence: "key",
        rel: "touches",
        to: `linear:${key}`,
        from: post.input.idempotencyKey,
        workItem: itemId,
      });
    }
    out.shared.push({
      kind: "standup",
      orgId: org.id,
      split: org.split,
      subject: post.input.subject,
      events: [post.input.idempotencyKey],
      items: picked.map(({ itemId }) => itemId),
    });
  }
};

const listing = (style: string, shipped: Shipped) => {
  if (style === "url") {
    return `- ${shipped.url}`;
  }
  return style === "pr-number"
    ? `- #${shipped.number}`
    : `- ${shipped.summary}`;
};

export const addDeploys = (org: Org, out: Out) => {
  const { rng, templates } = org;
  for (const repo of org.repos) {
    const merged = org.shipped
      .filter((shipped) => shipped.repo === repo)
      .sort((a, b) => a.mergedAt - b.mergedAt);
    for (let at = 0; at < merged.length; ) {
      const batch = merged.slice(at, at + rng.range(3, 8));
      at += batch.length;
      const last = batch.at(-1) as Shipped;
      const style = rng.weighted([
        ["url", 35],
        ["pr-number", 35],
        ["paraphrase", 30],
      ] as const);
      const deploy = deployEvent(org, {
        repo,
        id: fresh(org, `${repo.full}/deploy`, 90_000),
        sha: last.sha,
        t: last.mergedAt + rng.range(20, 300) * MINUTE,
        text: [
          say(templates, rng, "deploy-head", { repo: repo.name }),
          ...batch.map((shipped) => listing(style, shipped)),
          say(templates, rng, "deploy-foot"),
        ].join("\n"),
      });
      out.events.push(deploy);
      for (const shipped of batch) {
        out.links.push({
          rel: "touches",
          to: shipped.subject,
          from: deploy.input.idempotencyKey,
          workItem: shipped.itemId,
          evidence: shipped === last ? "sha" : style,
        });
      }
      out.shared.push({
        kind: "deploy",
        orgId: org.id,
        split: org.split,
        subject: deploy.input.subject,
        events: [deploy.input.idempotencyKey],
        items: [...new Set(batch.map(({ itemId }) => itemId))],
      });
    }
  }
};
