import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ask, askId, CHARLIE, group, join, post } from "../inbox/inbox-support";
import { work } from "../support/test-store";
import {
  commit,
  deployed,
  deployLayer,
  deployment,
  githubOf,
  headOf,
  merged,
  opened,
  pull,
  settle,
  shaOf,
} from "./deploy-support";
import {
  attached,
  idOf,
  link,
  message,
  partOf,
  stamp,
  ticket,
  write,
} from "./work-support";

const BEFORE = { at: "2026-11-30T10:00:00Z" };
const AFTER = { at: "2026-12-02T10:00:00Z" };
const ASKED = { at: "2026-11-30T08:00:00Z" };
const ANSWERED = { at: "2026-11-30T09:00:00Z" };

const told = (org: string) =>
  Effect.gen(function* () {
    const github = yield* githubOf(org);
    yield* join(org, CHARLIE);
    yield* github("pull_request", opened(1));
    const event = yield* post(org, message(1), undefined, ASKED);
    yield* ask(org, { id: askId(1), root: message(1), event });
    yield* link(org, message(1), pull(1), "discusses");
    yield* settle(org);
    yield* post(org, message(1), CHARLIE, ANSWERED);
    return github;
  });

const tellOf = (org: string) =>
  Effect.map(group(org, CHARLIE, "needsYou"), (items) =>
    items.map((item) => [item.shownAs, item.cause])
  );

it.live(deployLayer)("deploys of a merge commit", (test) => {
  test.effect("a deploy of the merge sha puts the chain live", () =>
    Effect.gen(function* () {
      const org = "org_deploy_live";
      const github = yield* told(org);
      yield* github("pull_request", merged(1, shaOf(1)));
      yield* github("deployment", deployed(7, shaOf(1), "created"));
      yield* github("deployment_status", deployed(7, shaOf(1), "in_progress"));
      yield* settle(org);
      const chain = idOf(org, pull(1));
      expect((yield* partOf(org)).get(commit(shaOf(1)))).toBe(chain);
      expect(yield* attached(org, deployment(7))).toEqual([
        { kind: "touches", work_id: chain },
      ]);
      expect(yield* tellOf(org)).toEqual([
        ["tell", expect.objectContaining({ news: "rollingOut" })],
      ]);
      yield* github("deployment_status", deployed(7, shaOf(1), "success"));
      yield* settle(org);
      const view = yield* work(org, pull(1));
      expect(view.board).toBe("shipped");
      expect(view.events.map((event) => String(event.type))).toContain(
        "github.deployment.success"
      );
      expect(yield* tellOf(org)).toEqual([
        [
          "tell",
          expect.objectContaining({
            news: "live",
            pr: 1,
            event: expect.objectContaining({
              type: "github.deployment.success",
            }),
          }),
        ],
      ]);
    })
  );

  test.effect(
    "a deploy of a sha two pull requests merged as names neither",
    () =>
      Effect.gen(function* () {
        const org = "org_deploy_two_pulls";
        const github = yield* told(org);
        yield* github("pull_request", opened(2));
        yield* github("pull_request", merged(1, shaOf(1)));
        yield* github("pull_request", merged(2, shaOf(1)));
        yield* github("deployment_status", deployed(7, shaOf(1), "success"));
        yield* settle(org);
        const [[, cause] = []] = yield* tellOf(org);
        expect(cause).toMatchObject({ news: "live" });
        expect(cause).not.toHaveProperty("pr");
      })
  );

  test.effect("a chain reopened after its deploy no longer reads live", () =>
    Effect.gen(function* () {
      const org = "org_deploy_reopened";
      yield* stamp(org, ticket(1), { state: "started" }, undefined, BEFORE);
      yield* link(org, pull(1), ticket(1));
      const github = yield* told(org);
      yield* github("pull_request", merged(1, shaOf(1)));
      yield* stamp(org, ticket(1), { state: "completed" }, undefined, BEFORE);
      yield* github("deployment_status", deployed(7, shaOf(1), "success"));
      yield* settle(org);
      expect((yield* work(org, ticket(1))).board).toBe("shipped");
      yield* stamp(org, ticket(1), { state: "started" }, undefined, AFTER);
      yield* settle(org);
      expect((yield* work(org, ticket(1))).board).toBe("in_progress");
    })
  );

  test.effect("a routine ticket update after the deploy keeps it live", () =>
    Effect.gen(function* () {
      const org = "org_deploy_assigned";
      yield* stamp(org, ticket(1), { state: "started" }, undefined, BEFORE);
      yield* link(org, pull(1), ticket(1));
      const github = yield* told(org);
      yield* github("pull_request", merged(1, shaOf(1)));
      yield* github("deployment_status", deployed(7, shaOf(1), "success"));
      yield* write(
        org,
        ticket(1),
        "linear.issue.assigned",
        { state: "started" },
        undefined,
        AFTER
      );
      yield* settle(org);
      expect((yield* work(org, ticket(1))).board).toBe("shipped");
      expect(yield* tellOf(org)).toEqual([
        ["tell", expect.objectContaining({ news: "live" })],
      ]);
    })
  );

  test.effect("a preview of the head commit never reads live", () =>
    Effect.gen(function* () {
      const org = "org_deploy_preview";
      const github = yield* told(org);
      const preview = deployed(6, headOf(1), "success", "Preview");
      yield* github("deployment_status", preview);
      yield* settle(org);
      const chain = idOf(org, pull(1));
      const previewed = [{ kind: "touches", work_id: chain }];
      expect((yield* partOf(org)).get(commit(headOf(1)))).toBe(chain);
      expect(yield* attached(org, deployment(6))).toEqual(previewed);
      expect(yield* tellOf(org)).toEqual([]);
      yield* github("pull_request", merged(1, shaOf(1)));
      yield* settle(org);
      expect(yield* attached(org, deployment(6))).toEqual(previewed);
      expect(yield* tellOf(org)).toEqual([
        ["tell", expect.objectContaining({ news: "rollingOut" })],
      ]);
      yield* github("deployment_status", deployed(7, shaOf(1), "success"));
      yield* settle(org);
      expect(yield* tellOf(org)).toEqual([
        ["tell", expect.objectContaining({ news: "live" })],
      ]);
    })
  );

  test.effect("a staging deploy of the merge sha never ships the chain", () =>
    Effect.gen(function* () {
      const org = "org_deploy_staging";
      yield* stamp(org, ticket(1), { state: "started" }, undefined, BEFORE);
      yield* link(org, pull(1), ticket(1));
      const github = yield* told(org);
      yield* github("pull_request", merged(1, shaOf(1)));
      for (const [id, environment] of [
        [8, "Preview"],
        [9, "staging"],
      ] as const) {
        yield* github(
          "deployment_status",
          deployed(id, shaOf(1), "success", environment)
        );
      }
      yield* settle(org);
      expect((yield* work(org, ticket(1))).board).not.toBe("shipped");
      expect(yield* tellOf(org)).not.toContainEqual([
        "tell",
        expect.objectContaining({ news: "live" }),
      ]);
    })
  );
});
