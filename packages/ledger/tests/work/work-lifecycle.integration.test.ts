import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { readWatermark } from "../../src/store/watermark";
import { rows } from "../support/test-store";
import {
  attached,
  derive,
  idOf,
  item,
  lifecycle,
  link,
  message,
  partOf,
  pr,
  stamp,
  ticket,
  workLayer,
  write,
} from "./work-support";

const lifecycleCount = (org: string) =>
  Effect.map(
    rows<{ total: number }>(
      sql`select count(*)::int as total from ledger.events where org_id = ${org} and subject like 'work:%'`
    ),
    ([row]) => row?.total
  );

it.live(workLayer)("work lifecycle", (test) => {
  test.effect(
    "a ticket closes on done, settles, and reopens with the ticket",
    () =>
      Effect.gen(function* () {
        const org = "org_work_close";
        yield* stamp(org, ticket(1), { state: "open" });
        yield* stamp(org, pr(1), { state: "open" });
        yield* link(org, pr(1), ticket(1));
        let cursor = yield* derive(org, 0);
        const id = idOf(org, ticket(1));
        expect((yield* item(org, id))?.state).toBe("open");
        yield* stamp(org, pr(1), { state: "merged" });
        yield* stamp(org, ticket(1), { state: "done" });
        cursor = yield* derive(org, cursor);
        expect((yield* item(org, id))?.state).toBe("closed");
        yield* stamp(org, ticket(1), { state: "in_progress" });
        yield* derive(org, cursor);
        expect((yield* item(org, id))?.state).toBe("open");
        expect(yield* lifecycle(org, id)).toEqual([
          "opened",
          "merged",
          "closed",
          "settled",
          "reopened",
        ]);
      })
  );

  test.effect("a PR-only item closes when its PRs are merged or closed", () =>
    Effect.gen(function* () {
      const org = "org_work_pr_close";
      yield* stamp(org, pr(1), { state: "merged" });
      yield* stamp(org, pr(2), { state: "open" });
      yield* stamp(org, pr(3), { state: "closed" });
      yield* link(org, pr(2), pr(1), "child_of");
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, pr(3))))?.state).toBe("closed");
      expect((yield* item(org, idOf(org, pr(1))))?.state).toBe("open");
      yield* stamp(org, pr(2), { state: "merged" });
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, pr(1))))?.state).toBe("closed");
    })
  );

  test.effect("a merged implementing PR leaves an unfinished ticket open", () =>
    Effect.gen(function* () {
      const org = "org_work_closing_link";
      yield* stamp(org, ticket(1), { state: "in_progress" });
      yield* stamp(org, pr(1), { state: "merged" });
      yield* link(org, pr(1), ticket(1), "fixes");
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("open");
    })
  );

  test.effect("a merged PR without a closing link leaves the ticket open", () =>
    Effect.gen(function* () {
      const org = "org_work_no_closing_link";
      yield* stamp(org, ticket(1), { state: "open" });
      yield* stamp(org, pr(1), { state: "merged" });
      yield* link(org, pr(1), ticket(1), "child_of");
      yield* derive(org, 0);
      expect((yield* partOf(org)).get(pr(1))).toBe(idOf(org, ticket(1)));
      expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("open");
    })
  );

  test.effect(
    "a suggested closing link neither joins nor closes the item",
    () =>
      Effect.gen(function* () {
        const org = "org_work_scored_closing";
        yield* stamp(org, ticket(1), { state: "open" });
        yield* stamp(org, pr(1), { state: "merged" });
        yield* link(org, pr(1), ticket(1), "fixes", "inferred");
        yield* derive(org, 0);
        expect((yield* partOf(org)).get(pr(1))).toBe(idOf(org, pr(1)));
        expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("open");
      })
  );

  test.effect(
    "a confident auto closing link joins the item and leaves its state to the ticket",
    () =>
      Effect.gen(function* () {
        const org = "org_work_auto_closing";
        yield* stamp(org, ticket(1), { state: "open" });
        yield* stamp(org, pr(1), { state: "merged" });
        yield* link(org, pr(1), ticket(1), "fixes", "auto");
        yield* derive(org, 0);
        expect((yield* partOf(org)).get(pr(1))).toBe(
          (yield* partOf(org)).get(ticket(1))
        );
        expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("open");
      })
  );

  test.effect("a done ticket closes with an open PR already attached", () =>
    Effect.gen(function* () {
      const org = "org_work_open_change";
      yield* stamp(org, ticket(1), { state: "open" });
      yield* stamp(org, pr(1), { state: "open" });
      yield* link(org, pr(1), ticket(1));
      yield* stamp(org, ticket(1), { state: "done" });
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("closed");
    })
  );

  test.effect(
    "an open PR attached after the ticket is done reopens it until it finishes",
    () =>
      Effect.gen(function* () {
        const org = "org_work_late_change";
        const id = idOf(org, ticket(1));
        yield* stamp(org, ticket(1), { state: "done" });
        yield* stamp(org, pr(1), { state: "open" });
        let cursor = yield* derive(org, 0);
        expect((yield* item(org, id))?.state).toBe("closed");
        yield* link(org, pr(1), ticket(1));
        cursor = yield* derive(org, cursor);
        expect((yield* item(org, id))?.state).toBe("open");
        yield* stamp(org, pr(1), { state: "merged" });
        yield* derive(org, cursor);
        expect((yield* item(org, id))?.state).toBe("closed");
        expect(yield* lifecycle(org, id)).toEqual([
          "opened",
          "closed",
          "settled",
          "reopened",
          "merged",
          "closed",
          "settled",
        ]);
      })
  );

  test.effect("a linked PR reopened after the ticket is done reopens it", () =>
    Effect.gen(function* () {
      const org = "org_work_change_reopened";
      const id = idOf(org, ticket(1));
      yield* stamp(org, ticket(1), { state: "open" });
      yield* stamp(org, pr(1), { state: "closed" });
      yield* link(org, pr(1), ticket(1));
      yield* stamp(org, ticket(1), { state: "done" });
      const cursor = yield* derive(org, 0);
      expect((yield* item(org, id))?.state).toBe("closed");
      yield* stamp(org, pr(1), { state: "reopened" });
      yield* derive(org, cursor);
      expect((yield* item(org, id))?.state).toBe("open");
    })
  );

  test.effect("an off-topic reply in a linked thread joins nothing", () =>
    Effect.gen(function* () {
      const org = "org_work_offtopic";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, message(1));
      yield* stamp(org, message(2));
      yield* link(org, message(1), pr(1), "discusses");
      yield* link(org, message(2), message(1), "replies_to");
      const cursor = yield* derive(org, 0);
      const members = yield* partOf(org);
      expect(members.get(message(1))).toBe(idOf(org, pr(1)));
      expect(members.has(message(2))).toBe(false);
      yield* link(org, message(2), pr(1), "about", "inferred");
      yield* derive(org, cursor);
      expect((yield* partOf(org)).has(message(2))).toBe(false);
      expect(yield* attached(org, message(2))).toEqual([]);
    })
  );

  test.effect("an auto link joins a subject to the work it is about", () =>
    Effect.gen(function* () {
      const org = "org_work_auto";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, message(2));
      const cursor = yield* derive(org, 0);
      yield* link(org, message(2), pr(1), "about", "auto");
      yield* derive(org, cursor);
      expect((yield* partOf(org)).get(message(2))).toBe(idOf(org, pr(1)));
    })
  );

  test.effect(
    "a subject with auto links to two works attaches to both without merging them",
    () =>
      Effect.gen(function* () {
        const org = "org_work_auto_spread";
        yield* stamp(org, pr(1), { state: "open" });
        yield* stamp(org, pr(2), { state: "open" });
        yield* stamp(org, message(3));
        yield* link(org, message(3), pr(1), "discusses", "auto");
        yield* link(org, message(3), pr(2), "discusses", "auto");
        yield* derive(org, 0);
        const parts = yield* partOf(org);
        expect(parts.get(pr(1))).not.toBe(parts.get(pr(2)));
        expect(parts.has(message(3))).toBe(false);
        expect(
          (yield* attached(org, message(3)))
            .map((row) => row.work_id)
            .toSorted()
        ).toEqual([idOf(org, pr(1)), idOf(org, pr(2))].toSorted());
      })
  );

  test.effect(
    "a subject with auto links to a PR and the PR shipping it attaches to both without merging them",
    () =>
      Effect.gen(function* () {
        const org = "org_work_auto_spread_ships";
        yield* stamp(org, pr(1), { state: "open" });
        yield* stamp(org, pr(2), { state: "open" });
        yield* stamp(org, message(3));
        yield* link(org, pr(2), pr(1), "ships");
        yield* link(org, message(3), pr(1), "discusses", "auto");
        yield* link(org, message(3), pr(2), "discusses", "auto");
        yield* derive(org, 0);
        const parts = yield* partOf(org);
        expect(parts.get(pr(1))).not.toBe(parts.get(pr(2)));
        expect(parts.has(message(3))).toBe(false);
        expect(
          (yield* attached(org, message(3)))
            .map((row) => row.work_id)
            .toSorted()
        ).toEqual([idOf(org, pr(1)), idOf(org, pr(2))].toSorted());
      })
  );

  test.effect(
    "a thread with auto links to a ticket and the PR implementing it joins their one work",
    () =>
      Effect.gen(function* () {
        const org = "org_work_auto_same";
        yield* stamp(org, ticket(1), { state: "open" });
        yield* stamp(org, pr(2), { state: "open" });
        yield* stamp(org, message(3));
        yield* link(org, pr(2), ticket(1), "implements", "auto");
        yield* link(org, message(3), pr(2), "discusses", "auto");
        yield* link(org, message(3), ticket(1), "discusses", "auto");
        yield* derive(org, 0);
        const parts = yield* partOf(org);
        expect(parts.get(pr(2))).toBe(parts.get(ticket(1)));
        expect(parts.get(message(3))).toBe(parts.get(ticket(1)));
      })
  );

  test.effect(
    "an approving review changes neither an open nor a merged PR",
    () =>
      Effect.gen(function* () {
        const org = "org_work_review_state";
        yield* stamp(org, pr(1), { state: "open" });
        yield* stamp(org, pr(2), { state: "merged" });
        yield* write(org, pr(1), "github.review.approved", {
          state: "approved",
        });
        yield* write(org, pr(2), "github.review.approved", {
          state: "approved",
        });
        yield* derive(org, 0);
        expect((yield* item(org, idOf(org, pr(1))))?.state).toBe("open");
        expect((yield* item(org, idOf(org, pr(2))))?.state).toBe("closed");
      })
  );

  test.effect("a merged PR stays closed under many later events", () =>
    Effect.gen(function* () {
      const org = "org_work_busy_pr";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(1), { state: "merged" });
      const cursor = yield* derive(org, 0);
      for (let n = 0; n < 12; n += 1) {
        yield* write(
          org,
          pr(1),
          n % 2 === 0 ? "github.comment.created" : "github.review.commented",
          n % 2 === 0 ? {} : { state: "commented" }
        );
      }
      yield* derive(org, cursor);
      expect((yield* item(org, idOf(org, pr(1))))?.state).toBe("closed");
    })
  );

  test.effect("a PR reopened after closing reopens its item", () =>
    Effect.gen(function* () {
      const org = "org_work_pr_reopen";
      const id = idOf(org, pr(1));
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(1), { state: "closed" });
      let cursor = yield* derive(org, 0);
      expect((yield* item(org, id))?.state).toBe("closed");
      yield* stamp(org, pr(1), { state: "reopened" });
      cursor = yield* derive(org, cursor);
      expect((yield* item(org, id))?.state).toBe("open");
      yield* write(org, pr(1), "github.review.approved", { state: "approved" });
      yield* derive(org, cursor);
      expect((yield* item(org, id))?.state).toBe("open");
      expect(yield* lifecycle(org, id)).toEqual([
        "opened",
        "closed",
        "settled",
        "reopened",
      ]);
    })
  );

  test.effect("a closed GitHub issue closes its ticket's item", () =>
    Effect.gen(function* () {
      const org = "org_work_issue_close";
      const issue = "github:acme/app/issues/1";
      yield* write(org, issue, "github.issue.opened", { state: "open" });
      yield* write(org, issue, "github.issue.closed", { state: "closed" });
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, issue)))?.state).toBe("closed");
    })
  );

  test.effect("deriving again with nothing new writes nothing", () =>
    Effect.gen(function* () {
      const org = "org_work_idempotent";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, ticket(1), { state: "open" });
      yield* link(org, pr(1), ticket(1));
      const cursor = yield* derive(org, 0);
      const settled = yield* lifecycleCount(org);
      const db = yield* LedgerDatabase;
      const watermark = yield* readWatermark(db, org);
      yield* derive(org, 0);
      const again = yield* derive(org, cursor);
      expect(yield* lifecycleCount(org)).toBe(settled);
      expect(yield* readWatermark(db, org)).toBe(watermark);
      expect(yield* readWatermark(db, org)).toBeGreaterThanOrEqual(again);
      const [stale] = yield* rows<{ stale: number }>(
        sql`select count(*)::int as stale from ledger.work_members where org_id = ${org} and seq > ${yield* readWatermark(db, org)}`
      );
      expect(stale?.stale).toBe(0);
    })
  );
});
