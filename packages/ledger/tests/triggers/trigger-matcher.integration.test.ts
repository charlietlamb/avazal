import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { execute } from "../support/test-store";
import {
  deployed,
  githubOf,
  merged,
  opened,
  pull,
  settle,
  shaOf,
} from "../work/deploy-support";
import { idOf, link, ticket } from "../work/work-support";
import {
  AFTER,
  arm,
  BEFORE,
  CUSTOMER,
  fired,
  labelled,
  match,
  merge,
  shipped,
  triggerLayer,
} from "./trigger-support";

const production = (org: string) => [
  {
    work_id: idOf(org, pull(1)),
    cause: "deployments.production",
    state: "pending",
  },
];

it.live(triggerLayer)("trigger matching", (test) => {
  test.effect("a production deploy of a customer-issue chain fires once", () =>
    Effect.gen(function* () {
      const org = "org_trg_fires";
      yield* arm(org);
      yield* shipped(org);
      expect(yield* match(org)).toBe(1);
      expect(yield* match(org)).toBe(0);
      expect(yield* fired(org)).toEqual(production(org));
    })
  );

  test.effect(
    "pull requests match on base branch without a Linear ticket",
    () =>
      Effect.gen(function* () {
        const org = "org_trg_pull";
        yield* arm(org, {
          when: {
            deployments: undefined,
            pullRequests: { _tag: "Only", values: ["opened", "merged"] },
            branches: { _tag: "Only", values: ["main"] },
            chain: undefined,
          },
        });
        const github = yield* githubOf(org);
        const wrong = opened(2);
        yield* github("pull_request", {
          ...wrong,
          pull_request: { ...wrong.pull_request, base: { ref: "staging" } },
        });
        yield* github("pull_request", opened(1, "PR evidence"));
        yield* github("pull_request", merged(1, shaOf(1)));
        yield* settle(org);
        expect(yield* match(org)).toBe(2);
        yield* github("pull_request", opened(1, "PR evidence"));
        yield* settle(org);
        expect(yield* match(org)).toBe(0);
        expect((yield* fired(org)).map(({ cause }) => cause).sort()).toEqual([
          "pullRequests.merged",
          "pullRequests.opened",
        ]);
      })
  );

  test.effect("a preview deploy does not fire", () =>
    Effect.gen(function* () {
      const org = "org_trg_preview";
      yield* arm(org);
      yield* shipped(org, "Preview");
      expect(yield* match(org)).toBe(0);
      expect(yield* fired(org)).toEqual([]);
    })
  );

  test.effect("a trigger that picked previews fires on one", () =>
    Effect.gen(function* () {
      const org = "org_trg_preview_picked";
      yield* arm(org, {
        when: { deployments: { _tag: "Only", values: ["preview"] } },
      });
      yield* shipped(org, "Preview");
      expect(yield* match(org)).toBe(1);
    })
  );

  test.effect("an unlabelled ticket does not fire", () =>
    Effect.gen(function* () {
      const org = "org_trg_unlabelled";
      yield* arm(org);
      yield* shipped(org, "Production", ["bug"]);
      expect(yield* match(org)).toBe(0);
    })
  );

  test.effect("a label added after the deploy does not fire", () =>
    Effect.gen(function* () {
      const org = "org_trg_late_label";
      yield* arm(org);
      yield* shipped(org, "Production", ["bug"]);
      expect(yield* match(org)).toBe(0);
      yield* labelled(org, 1, CUSTOMER, AFTER);
      yield* settle(org);
      expect(yield* match(org)).toBe(0);
      expect(yield* fired(org)).toEqual([]);
    })
  );

  test.effect("a redeploy of the same chain does not fire again", () =>
    Effect.gen(function* () {
      const org = "org_trg_redeploy";
      yield* arm(org);
      const github = yield* shipped(org);
      expect(yield* match(org)).toBe(1);
      yield* github("deployment_status", deployed(8, shaOf(1), "success"));
      yield* settle(org);
      expect(yield* match(org)).toBe(0);
      expect(yield* fired(org)).toEqual(production(org));
    })
  );

  test.effect(
    "a deploy from before the trigger was enabled fires nothing",
    () =>
      Effect.gen(function* () {
        const org = "org_trg_backfill";
        yield* arm(org, { since: "2026-12-05T00:00:00Z" });
        yield* shipped(org);
        expect(yield* match(org)).toBe(0);
      })
  );

  test.effect(
    "a replay from the start and a restart mid-cursor do not refire",
    () =>
      Effect.gen(function* () {
        const org = "org_trg_replay";
        yield* arm(org);
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        yield* execute(
          sql`update ledger.trigger_cursors set seq = 0 where org_id = ${org}`
        );
        expect(yield* match(org)).toBe(0);
        expect(yield* fired(org)).toEqual(production(org));
      })
  );

  test.effect(
    "a deploy attached to its chain after a pass fires once it lands",
    () =>
      Effect.gen(function* () {
        const org = "org_trg_late_attach";
        yield* arm(org);
        const github = yield* merge(org);
        yield* github("deployment_status", deployed(7, shaOf(1), "success"));
        expect(yield* match(org)).toBe(0);
        yield* settle(org);
        expect(yield* match(org)).toBe(1);
        expect(yield* fired(org)).toEqual(production(org));
      })
  );

  test.effect(
    "a ticket linked after the deploy fires if it was labelled before it",
    () =>
      Effect.gen(function* () {
        const org = "org_trg_late_ticket";
        yield* arm(org);
        const github = yield* githubOf(org);
        yield* github("pull_request", opened(1));
        yield* labelled(org, 1, CUSTOMER, BEFORE);
        yield* github("pull_request", merged(1, shaOf(1)));
        yield* github("deployment_status", deployed(7, shaOf(1), "success"));
        yield* settle(org);
        expect(yield* match(org)).toBe(0);
        yield* link(org, pull(1), ticket(1));
        yield* settle(org);
        expect(yield* match(org)).toBe(1);
      })
  );
});
