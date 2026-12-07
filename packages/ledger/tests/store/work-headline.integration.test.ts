import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { work, workList } from "../support/test-store";
import {
  deploy,
  derive,
  link,
  pr,
  stamp,
  ticket,
  workLayer,
  write,
} from "../work/work-support";

const boards = (org: string) =>
  workList(org, { limit: 100 }).pipe(
    Effect.map((page) =>
      Object.fromEntries(page.items.map(({ key, board }) => [key, board]))
    )
  );

const eventOf = (org: string, subject: string, type: string) =>
  Effect.map(work(org, subject), (view) =>
    view.events.find((event) => event.type === type)
  );

it.live(workLayer)("work headline", (test) => {
  test.effect("comments and reviews never rename or re-state an item", () =>
    Effect.gen(function* () {
      const org = "org_head_noise";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, ticket(1), { state: "In Progress" });
      yield* write(org, pr(1), "github.comment.created", { state: "created" });
      yield* write(org, pr(1), "github.review.approved", {
        state: "approved",
      });
      yield* write(org, ticket(1), "linear.comment.created", { state: "x" });
      yield* derive(org, 0);
      const page = yield* workList(org, { limit: 10 });
      const byKey = Object.fromEntries(page.items.map((s) => [s.key, s]));
      const opened = yield* eventOf(org, pr(1), "github.pull_request.opened");
      const moved = yield* eventOf(org, ticket(1), "linear.issue.moved");
      expect(byKey["app#1"]?.title).toBe(opened?.title ?? "");
      expect(byKey["app#1"]?.board).toBe("in_review");
      expect(byKey["ENG-1"]?.title).toBe(moved?.title ?? "");
      expect(byKey["ENG-1"]?.board).toBe("in_progress");
      expect((yield* work(org, pr(1))).title).toBe(opened?.title ?? "");
      expect((yield* work(org, ticket(1))).board).toBe("in_progress");
    })
  );

  test.effect(
    "a chain links to its anchor's own URL, not a review's deep link",
    () =>
      Effect.gen(function* () {
        const org = "org_head_url";
        const opened = "https://github.com/acme/app/pull/1";
        yield* stamp(org, pr(1), { state: "open" }, undefined, {
          at: "2026-12-07T15:33:00Z",
          url: opened,
        });
        yield* write(org, pr(1), "github.review.approved", {}, undefined, {
          at: "2026-12-07T15:40:00Z",
          url: `${opened}#pullrequestreview-1`,
        });
        yield* stamp(org, pr(2), { state: "open" });
        yield* derive(org, 0);
        const urls = Object.fromEntries(
          (yield* workList(org, { limit: 10 })).items.map(({ key, url }) => [
            key,
            url,
          ])
        );
        expect(urls).toEqual({ "app#1": opened, "app#2": undefined });
        expect((yield* work(org, pr(1))).url).toBe(opened);
      })
  );

  test.effect(
    "an anchor with no lifecycle event falls back to its latest",
    () =>
      Effect.gen(function* () {
        const org = "org_head_fallback";
        yield* write(org, pr(9), "github.comment.created");
        yield* derive(org, 0);
        const [only] = (yield* workList(org, { limit: 10 })).items;
        const comment = yield* eventOf(org, pr(9), "github.comment.created");
        expect(only?.key).toBe("app#9");
        expect(only?.title).toBe(comment?.title ?? "");
        expect(only?.board).toBe("todo");
      })
  );

  test.effect(
    "finished work is shipped and abandoned work is closed or canceled",
    () =>
      Effect.gen(function* () {
        const org = "org_head_finished";
        yield* stamp(org, pr(1), { state: "merged" });
        yield* stamp(org, pr(2), { state: "closed" });
        yield* stamp(org, ticket(1), { state: "Done" });
        yield* stamp(org, ticket(2), { state: "Completed" });
        yield* stamp(org, ticket(3), { state: "Canceled" });
        yield* stamp(org, ticket(4), { state: "Todo" });
        yield* derive(org, 0);
        expect(yield* boards(org)).toEqual({
          "app#1": "shipped",
          "app#2": "closed",
          "ENG-1": "shipped",
          "ENG-2": "shipped",
          "ENG-3": "canceled",
          "ENG-4": "todo",
        });
      })
  );

  test.effect("a finished ticket outranks its still open pull request", () =>
    Effect.gen(function* () {
      const org = "org_head_ticket_done";
      yield* stamp(org, ticket(1), { state: "Done" });
      yield* stamp(org, pr(1), { state: "open" });
      yield* link(org, pr(1), ticket(1));
      yield* stamp(org, ticket(2), { state: "Canceled" });
      yield* stamp(org, pr(2), { state: "open" });
      yield* link(org, pr(2), ticket(2));
      yield* derive(org, 0);
      expect(yield* boards(org)).toEqual({
        "ENG-1": "shipped",
        "ENG-2": "canceled",
      });
    })
  );

  test.effect("a failed deploy outranks a merged pull request", () =>
    Effect.gen(function* () {
      const org = "org_head_deploy";
      yield* stamp(org, pr(1), { state: "merged" });
      yield* write(org, deploy(1), "github.deployment.failure");
      yield* link(org, deploy(1), pr(1), "ships");
      yield* derive(org, 0);
      expect(yield* boards(org)).toEqual({ "app#1": "deploy_failed" });
    })
  );

  test.effect("a chain's status is its latest milestone with its detail", () =>
    Effect.gen(function* () {
      const org = "org_head_status";
      yield* stamp(org, pr(1), { state: "merged" });
      yield* write(org, pr(1), "github.comment.created");
      yield* write(org, deploy(1), "github.deployment.failure", {
        environment: "infra",
      });
      yield* link(org, deploy(1), pr(1), "ships");
      yield* derive(org, 0);
      const [only] = (yield* workList(org, { limit: 10 })).items;
      expect(only?.status?.type).toBe("github.deployment.failure");
      expect(only?.status?.detail).toBe("infra");
    })
  );

  test.effect("a merge outranks the push to main that follows it", () =>
    Effect.gen(function* () {
      const org = "org_head_merge_push";
      yield* stamp(org, pr(1), { state: "merged" });
      yield* write(org, pr(1), "github.commit.pushed", { branch: "main" });
      yield* derive(org, 0);
      const [only] = (yield* workList(org, { limit: 10 })).items;
      expect(only?.status?.type).toBe("github.pull_request.merged");
    })
  );
});
