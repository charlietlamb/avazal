import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { workList } from "../../support/test-store";
import {
  close,
  merge,
  openPull,
  readyForReview,
  reopen,
  toDraft,
} from "../harness/github-steps";
import { eventsOf, failedDeliveries, itemsOf } from "../harness/reads";
import { scenarioLayer } from "../harness/scenario-layer";
import { type Org, syntheticOrg } from "../harness/synthetic-org";

const PULL = "github:avazal/core/pull/1205";

const settled = (org: Org) =>
  Effect.gen(function* () {
    yield* org.transport.settle;
    expect(yield* failedDeliveries(org)).toEqual([]);
    const [summary] = (yield* workList(org.id, { limit: 100 })).items;
    return {
      types: (yield* eventsOf(org)).map(({ type }) => type),
      items: yield* itemsOf(org),
      board: summary?.board,
    };
  });

const opened = (org: Org) =>
  openPull(org, "dedupe", "dan", "Skips duplicates.", { day: 1, hour: 9 });

it.live(scenarioLayer)("pull request lifecycle through the chain", (test) => {
  test.effect("a closed pull request reopens its chain", () =>
    Effect.gen(function* () {
      const org = yield* syntheticOrg("pr-reopen-closed");
      yield* opened(org);
      yield* close(org, "dedupe", "dan", { day: 1, hour: 10 });
      const shut = yield* settled(org);
      expect(shut.items).toEqual([{ anchor: PULL, state: "closed" }]);
      expect(shut.board).toBe("closed");

      yield* reopen(org, "dedupe", "dan", { day: 1, hour: 11 });
      const back = yield* settled(org);
      expect(back.types).toEqual([
        "github.pull_request.opened",
        "github.pull_request.closed",
        "github.pull_request.reopened",
      ]);
      expect(back.items).toEqual([{ anchor: PULL, state: "open" }]);
      expect(back.board).not.toBe("closed");
    })
  );

  test.effect("a late reopen from before the merge leaves it shipped", () =>
    Effect.gen(function* () {
      const org = yield* syntheticOrg("pr-reopen-merged");
      yield* opened(org);
      yield* close(org, "dedupe", "dan", { day: 1, hour: 10 });
      yield* merge(org, "dedupe", "priya", { day: 1, hour: 12 });
      yield* reopen(org, "dedupe", "dan", { day: 1, hour: 11 });
      const after = yield* settled(org);
      expect(after.items).toEqual([{ anchor: PULL, state: "closed" }]);
      expect(after.board).toBe("shipped");
    })
  );

  test.effect("draft and ready reach the Ledger and keep the chain open", () =>
    Effect.gen(function* () {
      const org = yield* syntheticOrg("pr-draft-ready");
      yield* opened(org);
      yield* toDraft(org, "dedupe", "dan", { day: 1, hour: 10 });
      yield* readyForReview(org, "dedupe", "dan", { day: 1, hour: 11 });
      const ready = yield* settled(org);
      expect(ready.types).toEqual([
        "github.pull_request.opened",
        "github.pull_request.drafted",
        "github.pull_request.ready",
      ]);
      expect(ready.items).toEqual([{ anchor: PULL, state: "open" }]);

      yield* merge(org, "dedupe", "priya", { day: 1, hour: 12 });
      const shipped = yield* settled(org);
      expect(shipped.board).toBe("shipped");
      expect(shipped.items).toEqual([{ anchor: PULL, state: "closed" }]);
    })
  );
});
