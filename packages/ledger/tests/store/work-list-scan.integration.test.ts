import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { live, note } from "../support/notes";
import {
  append,
  atNextSeq,
  execute,
  seedSource,
  workList,
} from "../support/test-store";
import { derive, pr, stamp, workLayer } from "../work/work-support";

const COUNT = 510;
const SOURCE = "src_scan";

const idOf = sql`'wrk_' || lpad(n::text, 26, '0')`;

const seedQuietItems = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    for (let start = 1; start <= COUNT; start += 100) {
      const numbers = Array.from(
        { length: Math.min(100, COUNT - start + 1) },
        (_, offset) => start + offset
      );
      yield* append(
        org,
        live(
          SOURCE,
          numbers.map((n) => note(n))
        )
      );
    }
    yield* atNextSeq(org, (seq) => [
      sql`insert into ledger.work_items (org_id, id, state, anchor, opened_at, last_at, seq)
        select ${org}, ${idOf}, 'open', 'note:' || n, now(), now() - n * interval '1 second', ${seq}
        from generate_series(1, ${COUNT}) n`,
      sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq)
        select ${org}, 'note:' || n, ${idOf}, 'part_of', ${seq}
        from generate_series(1, ${COUNT}) n`,
    ]);
  });

it.live(workLayer, 120_000)("work list board scan", (test) => {
  test.effect(
    "a board that stays sparse past the scan cap returns a short page and a cursor to resume from",
    () =>
      Effect.gen(function* () {
        const org = "org_scan_cap";
        yield* stamp(org, pr(1), { state: "open" });
        yield* derive(org, 0);
        yield* execute(
          sql`update ledger.work_items set last_at = now() - interval '1 day' where org_id = ${org} and anchor = ${pr(1)}`
        );
        yield* seedQuietItems(org);
        yield* execute(sql`analyze`);

        const first = yield* workList(org, { board: "in_review", limit: 5 });
        expect(first.items).toEqual([]);
        expect(first.nextCursor).not.toBeNull();

        const second = yield* workList(org, {
          board: "in_review",
          limit: 5,
          cursor: first.nextCursor ?? "",
        });
        expect(second.items.map(({ key }) => key)).toEqual(["app#1"]);
        expect(second.nextCursor).toBeNull();
      })
  );
});
