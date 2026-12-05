import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { execute, rows } from "../support/test-store";
import {
  derive,
  idOf,
  link,
  message,
  partOf,
  pr,
  stamp,
  ticket,
  workLayer,
} from "./work-support";

const SUBJECTS = [
  ticket(1),
  pr(1),
  pr(2),
  pr(3),
  ticket(2),
  pr(4),
  pr(5),
  pr(6),
  ticket(3),
  message(1),
];

const LINKS: ReadonlyArray<readonly [string, string, string]> = [
  [pr(1), ticket(1), "implements"],
  [pr(2), ticket(1), "implements"],
  [pr(3), pr(2), "child_of"],
  [pr(4), ticket(2), "implements"],
  [pr(6), pr(5), "child_of"],
  [message(1), pr(3), "discusses"],
  [pr(5), ticket(2), "implements"],
  [ticket(2), ticket(1), "child_of"],
];

const deriveInBatches = (
  org: string,
  links: typeof LINKS,
  size: number,
  subjects = SUBJECTS
) =>
  Effect.gen(function* () {
    yield* Effect.forEach(subjects, (subject) => stamp(org, subject), {
      discard: true,
    });
    let cursor = 0;
    for (let start = 0; start < links.length; start += size) {
      for (const [from, to, rel] of links.slice(start, start + size)) {
        yield* link(org, from, to, rel);
      }
      cursor = yield* derive(org, cursor);
    }
  });

const anchorsOfIds = (org: string) =>
  Effect.map(partOf(org), (members) => {
    const names = new Map(
      SUBJECTS.map((subject) => [idOf(org, subject), subject])
    );
    return new Map(
      [...members].map(([subject, id]) => [subject, names.get(id)])
    );
  });

const groupsOf = (found: ReadonlyMap<string, string | undefined>) =>
  [...Map.groupBy(found.keys(), (subject) => found.get(subject)).values()]
    .map((group) => group.toSorted().join(","))
    .toSorted();

const history = (org: string) =>
  rows<{ subject: string; type: string }>(
    sql`select subject, type from ledger.events where org_id = ${org} and subject like 'work:%' order by subject, seq`
  );

it.live(workLayer)("work id stability", (test) => {
  test.effect(
    "for one event history, link order, batch size and rebuild give the same ids",
    () =>
      Effect.gen(function* () {
        yield* deriveInBatches("org_stable_1", LINKS, 1);
        yield* deriveInBatches("org_stable_3", LINKS, 3);
        yield* deriveInBatches("org_stable_all", LINKS, LINKS.length);
        yield* deriveInBatches("org_stable_rev", LINKS.toReversed(), 2);
        const results = yield* Effect.forEach(
          ["org_stable_1", "org_stable_3", "org_stable_all", "org_stable_rev"],
          anchorsOfIds
        );
        for (const found of results) {
          expect(found).toEqual(results[0] as typeof found);
        }
        expect(results[0]?.get(pr(6))).toBe(ticket(1));
        expect(results[0]?.get(message(1))).toBe(ticket(1));
        expect(results[0]?.get(ticket(3))).toBe(ticket(3));

        const before = yield* partOf("org_stable_1");
        const lifecycle = yield* history("org_stable_1");
        yield* execute(
          sql`delete from ledger.work_members where org_id = 'org_stable_1'`
        );
        yield* execute(
          sql`delete from ledger.work_items where org_id = 'org_stable_1'`
        );
        yield* derive("org_stable_1", 0);
        expect(yield* partOf("org_stable_1")).toEqual(before);
        expect(yield* history("org_stable_1")).toEqual(lifecycle);
      })
  );

  test.effect(
    "anchor arrival order keeps the grouping but names each item after its first-seen anchor",
    () =>
      Effect.gen(function* () {
        yield* deriveInBatches("org_stable_fwd", LINKS, 2);
        yield* deriveInBatches(
          "org_stable_anchor_rev",
          LINKS,
          2,
          SUBJECTS.toReversed()
        );
        const forward = yield* anchorsOfIds("org_stable_fwd");
        const reversed = yield* anchorsOfIds("org_stable_anchor_rev");
        expect(groupsOf(reversed)).toEqual(groupsOf(forward));
        expect(forward.get(message(1))).toBe(ticket(1));
        expect(reversed.get(message(1))).toBe(pr(6));
        expect(reversed.get(ticket(1))).toBe(pr(6));
        expect(reversed.get(ticket(3))).toBe(ticket(3));
      })
  );
});
