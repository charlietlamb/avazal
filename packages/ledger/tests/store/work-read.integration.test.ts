import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { WorkId } from "../../src/schema/ids";
import { readWatermark } from "../../src/store/watermark";
import { makeWork } from "../../src/store/work";
import { minutesAgo } from "../support/notes";
import { setSourceEnabled, work, workList } from "../support/test-store";
import {
  deploy,
  derive,
  idOf,
  link,
  pr,
  stamp,
  ticket,
  workLayer,
  write,
} from "../work/work-support";

const HIDDEN = "src_hidden";

const keys = (org: string) =>
  workList(org, { limit: 100 }).pipe(
    Effect.map((page) => page.items.map(({ key }) => key))
  );

const pin = (org: string) =>
  Effect.flatMap(LedgerDatabase, (db) => readWatermark(db, org)).pipe(
    Effect.orDie
  );

const workAt = (org: string, ref: string, asOfSeq: number) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    makeWork(db)(
      { orgId: org, viewer: null, asOfSeq },
      { ref: WorkId.make(ref), format: "concise" }
    )
  );

it.live(workLayer)("work reads", (test) => {
  test.effect("a deployment linked only by a suggestion never ships", () =>
    Effect.gen(function* () {
      const org = "org_read_auto";
      yield* stamp(org, pr(1), { state: "open" });
      yield* write(org, deploy(1), "github.deployment.success");
      yield* link(org, deploy(1), pr(1), "ships", "inferred");
      yield* write(org, deploy(2), "github.deployment.failure");
      yield* link(org, deploy(2), pr(1), "ships", "inferred");
      yield* derive(org, 0);
      const page = yield* workList(org, { limit: 10 });
      expect(page.items.map(({ board }) => board)).toEqual(["in_review"]);
      expect((yield* work(org, pr(1))).board).toBe("in_review");
    })
  );

  test.effect(
    "a chain reads links pointing into it from every method, suggestions apart",
    () =>
      Effect.gen(function* () {
        const org = "org_read_inbound";
        yield* stamp(org, pr(1), { state: "open" });
        yield* stamp(org, ticket(1), { state: "todo" });
        yield* write(org, deploy(1), "github.deployment.success");
        yield* link(org, ticket(1), pr(1), "discusses", "inferred");
        yield* link(org, deploy(1), pr(1), "ships", "auto");
        yield* derive(org, 0);
        const view = yield* work(org, pr(1));
        const shown = (links: typeof view.links) =>
          links.map((link) => `${link.from} ${link.rel}:${link.tier}`);
        expect(shown(view.suggestions)).toEqual([
          `${ticket(1)} discusses:inferred`,
        ]);
        expect(shown(view.links)).toContain(`${deploy(1)} ships:auto`);
      })
  );

  test.effect("a subject the viewer cannot see never bridges two works", () =>
    Effect.gen(function* () {
      const org = "org_read_bridge";
      yield* stamp(org, ticket(1));
      yield* stamp(org, ticket(2));
      yield* stamp(org, pr(1), { state: "open" }, HIDDEN);
      yield* link(org, pr(1), ticket(1));
      yield* link(org, pr(1), ticket(2));
      yield* setSourceEnabled(org, HIDDEN, false);
      yield* derive(org, 0);
      expect((yield* keys(org)).toSorted()).toEqual(["ENG-1", "ENG-2"]);
    })
  );

  test.effect("a work held only by attached subjects is not found", () =>
    Effect.gen(function* () {
      const org = "org_read_attached";
      yield* stamp(org, pr(1), { state: "open" }, HIDDEN);
      yield* write(org, deploy(1), "github.deployment.success");
      yield* link(org, deploy(1), pr(1), "ships");
      yield* derive(org, 0);
      expect(yield* keys(org)).toEqual(["app#1"]);
      yield* setSourceEnabled(org, HIDDEN, false);
      expect(yield* keys(org)).toEqual([]);
      const missing = yield* work(org, idOf(org, pr(1))).pipe(Effect.flip);
      expect(missing._tag).toBe("WorkNotFound");
    })
  );

  test.effect("a pinned read ignores a later merge and state change", () =>
    Effect.gen(function* () {
      const org = "org_read_pinned";
      yield* stamp(org, ticket(1), {}, undefined, { at: minutesAgo(30) });
      yield* stamp(org, pr(1), { state: "open" }, undefined, {
        at: minutesAgo(10),
      });
      const cursor = yield* derive(org, 0);
      const asOfSeq = yield* pin(org);
      yield* link(org, pr(1), ticket(1));
      yield* stamp(org, pr(1), { state: "merged" });
      yield* derive(org, cursor);
      const now = yield* work(org, pr(1));
      expect(String(now.item.id)).toBe(idOf(org, ticket(1)));
      const then = yield* workAt(org, idOf(org, pr(1)), asOfSeq);
      expect(then.item).toMatchObject({
        id: idOf(org, pr(1)),
        state: "open",
        anchor: pr(1),
      });
      expect(then.item.mergedInto).toBeUndefined();
      expect(then.members.map(({ subject }) => String(subject))).toEqual([
        pr(1),
      ]);
      expect(then.events.map(({ subject }) => String(subject))).toEqual([
        pr(1),
      ]);
      expect(then.board).toBe("in_review");
    })
  );

  test.effect("a pinned read ignores a later state change", () =>
    Effect.gen(function* () {
      const org = "org_read_state";
      yield* stamp(org, pr(1), { state: "open" });
      const cursor = yield* derive(org, 0);
      const asOfSeq = yield* pin(org);
      yield* stamp(org, pr(1), { state: "merged" });
      yield* derive(org, cursor);
      const ref = idOf(org, pr(1));
      expect((yield* work(org, ref)).item.state).toBe("closed");
      const then = yield* workAt(org, ref, asOfSeq);
      expect(then.item.state).toBe("open");
      expect(then.board).toBe("in_review");
      expect(then.eventCount).toBe(1);
    })
  );

  test.effect("a cursor keeps its place when an item is bumped later", () =>
    Effect.gen(function* () {
      const org = "org_read_bumped";
      yield* stamp(org, ticket(1), {}, undefined, { at: minutesAgo(30) });
      yield* stamp(org, pr(2), { state: "open" }, undefined, {
        at: minutesAgo(20),
      });
      yield* stamp(org, pr(3), { state: "open" }, undefined, {
        at: minutesAgo(10),
      });
      const cursor = yield* derive(org, 0);
      const first = yield* workList(org, { limit: 1 });
      expect(first.items.map(({ key }) => key)).toEqual(["app#3"]);
      yield* stamp(org, ticket(1), {});
      yield* derive(org, cursor);
      expect(yield* keys(org)).toEqual(["ENG-1", "app#3", "app#2"]);
      const second = yield* workList(org, {
        limit: 10,
        cursor: first.nextCursor ?? "",
      });
      expect(second.items.map(({ key }) => key)).toEqual(["app#2", "ENG-1"]);
      expect(second.nextCursor).toBeNull();
    })
  );
});
