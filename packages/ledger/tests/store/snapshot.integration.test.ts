import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import type { TimelineGroup } from "../../src/schema/timeline-get";
import { assignActor, moveMember, openWork, workId } from "../support/graph";
import { live, minutesAgo, note, replay } from "../support/notes";
import {
  append,
  createdIds,
  execute,
  rows,
  search,
  seedSource,
  storeLayer,
  tailAfter,
  timeline,
  workList,
} from "../support/test-store";

const idsOf = (page: { items: ReadonlyArray<{ id: string }> }) =>
  page.items.map((item) => item.id);

const ORG = "org_snapshot";
const SOURCE = "src_snapshot";
const ACTOR = "slack:user:u1";
const PERSON = "per_alex";

const summary = (group: TimelineGroup) => ({
  key: group._tag === "work" ? group.work.id : group.subject,
  latest: group.latest.id,
  title: group.latest.title,
  person: group.latest.person,
});

const written = (n: number, title = `note ${n}`) =>
  note(n, {
    title,
    actor: ACTOR,
    logicalId: `${SOURCE}:n${n}`,
    occurredAt: minutesAgo(n),
  });

it.live(storeLayer())("event store snapshots", (test) => {
  test.effect(
    "timeline pages stay stable across a version swap, a work remap and an identity remap",
    () =>
      Effect.gen(function* () {
        yield* seedSource(ORG, SOURCE);
        yield* assignActor(ORG, ACTOR, PERSON);
        const seeded = yield* append(
          ORG,
          live(
            SOURCE,
            [1, 2, 3, 4, 5].map((n) => written(n))
          )
        );
        yield* openWork(ORG, workId("a"), ["note:2", "note:4"]);

        const whole = yield* timeline(ORG, { person: PERSON, limit: 100 });
        const first = yield* timeline(ORG, { person: PERSON, limit: 1 });
        const pages = [...first.items];

        const third = seeded[2];
        yield* append(
          ORG,
          replay(SOURCE, [
            {
              ...written(3, "note 3 rewritten"),
              expects: third && "event" in third ? third.event.id : null,
            },
          ])
        );
        yield* openWork(ORG, workId("b"), ["note:5"]);
        yield* moveMember(ORG, "note:4", workId("b"));
        yield* assignActor(ORG, ACTOR, "per_sam");

        let cursor = first.nextCursor;
        while (cursor !== null) {
          const next = yield* timeline(ORG, {
            person: PERSON,
            limit: 1,
            cursor,
          });
          pages.push(...next.items);
          cursor = next.nextCursor;
        }
        expect(whole.items).toHaveLength(4);
        expect(pages.map(summary)).toEqual(whole.items.map(summary));

        const now = yield* timeline(ORG, { person: "per_sam", limit: 100 });
        expect(now.items.map(summary)).not.toEqual(whole.items.map(summary));
        expect(now.items.map((group) => group.latest.title)).toContain(
          "note 3 rewritten"
        );
      })
  );

  test.effect(
    "work list pages skip an item bumped above the cursor between pages",
    () =>
      Effect.gen(function* () {
        const org = "org_snapshot_work_list";
        yield* seedSource(org, SOURCE);
        yield* append(
          org,
          live(
            SOURCE,
            [1, 2, 3].map((n) => written(n))
          )
        );
        for (const [letter, subject] of [
          ["a", "note:1"],
          ["b", "note:2"],
          ["c", "note:3"],
        ] as const) {
          yield* openWork(org, workId(letter), [subject]);
        }
        const whole = yield* workList(org, { limit: 100 });
        const first = yield* workList(org, { limit: 1 });
        const ids = whole.items.map(({ item }) => String(item.id));
        const bumped = ids.at(-1) ?? "";
        yield* execute(
          sql`update ledger.work_items set last_at = now() + interval '1 minute' where org_id = ${org} and id = ${bumped}`
        );
        const pages = [...first.items];
        let cursor = first.nextCursor;
        while (cursor !== null) {
          const next = yield* workList(org, { limit: 1, cursor });
          pages.push(...next.items);
          cursor = next.nextCursor;
        }
        expect(ids).toHaveLength(3);
        expect(pages.map(({ item }) => String(item.id))).toEqual(
          ids.slice(0, 2)
        );
        const now = yield* workList(org, { limit: 100 });
        expect(String(now.items[0]?.item.id)).toBe(bumped);
        expect(now.items).toHaveLength(3);
      })
  );

  test.effect(
    "a log page pins its seq and tailAfter finds what was appended after it",
    () =>
      Effect.gen(function* () {
        const org = "org_snapshot_log";
        yield* seedSource(org, SOURCE);
        yield* append(
          org,
          live(
            SOURCE,
            [1, 2, 3].map((n) => written(n))
          )
        );
        const first = yield* search(org, { limit: 2 });
        const [watermark] = yield* rows<{ seq: number }>(
          sql`select seq::int as seq from ledger.watermarks where org_id = ${org}`
        );
        expect(first.asOfSeq).toBe(watermark?.seq ?? -1);

        const [added] = createdIds(
          yield* append(org, live(SOURCE, [written(9, "added later")]))
        );
        const second = yield* search(org, {
          limit: 2,
          cursor: first.nextCursor ?? "",
        });
        expect(second.asOfSeq).toBe(first.asOfSeq);
        expect(idsOf(second)).not.toContain(added);

        const caught = yield* tailAfter(org, { afterSeq: first.asOfSeq ?? 0 });
        expect(idsOf(caught)).toEqual([added ?? ""]);
        expect(caught.nextSeq).toBeGreaterThan(first.asOfSeq ?? 0);
      })
  );
});
