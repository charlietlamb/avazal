import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { visible, wholeOrg } from "../../../src/store/visible";
import { rows } from "../../support/test-store";
import type { Org } from "../harness/synthetic-org";
import type { LinkingStory } from "./story-steps";

const LATEST = Number.MAX_SAFE_INTEGER;

const pairKey = (a: string, b: string) => [a, b].sort().join(" ~ ");

const pairsOf = (groups: readonly (readonly string[])[]) =>
  new Set(
    groups.flatMap((group) =>
      group.flatMap((a, index) =>
        group.slice(index + 1).map((b) => pairKey(a, b))
      )
    )
  );

export const linksOf = (org: Org) =>
  rows<{ from: string; rel: string; tier: string; to: string }>(sql`
    select coalesce(e.subject, g.from_ref) as "from", g.to_ref as "to", g.rel, g.tier
    from ledger.edges g
    left join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org.id} and g.until_seq is null and g.rel <> 'replies_to'
      and g.tier <> 'rejected'
      and (g.from_ref not like 'evt\\_%' or (e.id is not null and ${visible(wholeOrg(org.id), LATEST)}))`);

export interface Quality {
  readonly absent: readonly string[];
  readonly dropped: readonly string[];
  readonly found: ReadonlySet<string>;
  readonly gold: ReadonlySet<string>;
}

export const qualityOf = (
  org: Org,
  story: LinkingStory,
  subjects: Record<string, string>
) =>
  Effect.gen(function* () {
    const known = (titles: readonly string[]) =>
      titles.flatMap((title) => (subjects[title] ? [subjects[title]] : []));
    const storySubjects = new Set(Object.values(subjects));
    const members = yield* rows<{ subject: string; work_id: string }>(sql`
      select subject, work_id from ledger.work_members
      where org_id = ${org.id} and until_seq is null`);
    const chains = [...Map.groupBy(members, (row) => row.work_id).values()].map(
      (group) =>
        [...new Set(group.map((row) => row.subject))].filter((subject) =>
          storySubjects.has(subject)
        )
    );
    const links = yield* linksOf(org);
    const linked = new Set(links.map(({ from, to }) => pairKey(from, to)));
    return {
      gold: pairsOf(story.groups.map(known)),
      found: pairsOf(chains),
      absent: (story.absent ?? [])
        .map(([a, b]) => pairKey(subjects[a] ?? a, subjects[b] ?? b))
        .filter((pair) => linked.has(pair)),
      dropped: (story.standing ?? [])
        .filter(
          ([a, b]) =>
            !links.some(
              (link) => link.from === subjects[a] && link.to === subjects[b]
            )
        )
        .map(([a, b]) => `${a} -> ${b}`),
    } satisfies Quality;
  });

export const scored = (qualities: readonly Quality[]) => {
  const count = (pick: (q: Quality) => number) =>
    qualities.reduce((sum, q) => sum + pick(q), 0);
  const hits = count((q) => [...q.found].filter((p) => q.gold.has(p)).length);
  const found = count((q) => q.found.size);
  const gold = count((q) => q.gold.size);
  return {
    pairs: { hits, found, gold },
    precision: found === 0 ? 1 : hits / found,
    recall: gold === 0 ? 1 : hits / gold,
    stale: count((q) => q.absent.length),
    dropped: count((q) => q.dropped.length),
  };
};
