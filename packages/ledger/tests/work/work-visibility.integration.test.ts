import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { execute, setSourceEnabled } from "../support/test-store";
import {
  derive,
  idOf,
  item,
  lifecycle,
  pr,
  stamp,
  workLayer,
} from "./work-support";

const HIDDEN = "src_hidden";

const closedByHiddenSource = <R>(
  org: string,
  hide: Effect.Effect<unknown, never, R>
) =>
  Effect.gen(function* () {
    yield* stamp(org, pr(1), { state: "open" });
    yield* stamp(org, pr(1), { state: "merged" }, HIDDEN);
    const cursor = yield* derive(org, 0);
    const id = idOf(org, pr(1));
    expect((yield* item(org, id))?.state).toBe("closed");
    yield* hide;
    yield* stamp(org, pr(1));
    yield* derive(org, cursor);
    expect((yield* item(org, id))?.state).toBe("open");
    expect(yield* lifecycle(org, id)).toEqual([
      "opened",
      "closed",
      "settled",
      "reopened",
    ]);
  });

it.live(workLayer)("work visibility", (test) => {
  test.effect("a disabled source's state stops driving its item", () =>
    closedByHiddenSource(
      "org_work_disabled",
      setSourceEnabled("org_work_disabled", HIDDEN, false)
    )
  );

  test.effect("an erased source's state stops driving its item", () =>
    closedByHiddenSource(
      "org_work_erased",
      execute(
        sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values ('org_work_erased', 'source', ${HIDDEN}, 1, ${HIDDEN}, now())`
      )
    )
  );

  test.effect("a subject seen only through a hidden source gets no item", () =>
    Effect.gen(function* () {
      const org = "org_work_hidden_only";
      yield* stamp(org, pr(7), { state: "open" }, HIDDEN);
      yield* setSourceEnabled(org, HIDDEN, false);
      yield* derive(org, 0);
      expect(yield* item(org, idOf(org, pr(7)))).toBeUndefined();
    })
  );
});
