import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ActorKey } from "../../src/schema/envelope";
import { PersonId } from "../../src/schema/ids";
import type { WorkListResult } from "../../src/schema/work-list";
import { assignActor } from "../support/graph";
import { minutesAgo } from "../support/notes";
import { setSourceEnabled, work, workList } from "../support/test-store";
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

const merged = { state: "merged" };

const boards = (page: WorkListResult) =>
  Object.fromEntries(page.items.map(({ key, board }) => [key, board]));

const everything = (org: string, limit = 100) =>
  workList(org, { limit }).pipe(Effect.map(boards));

const shipOne = (org: string, number: number, status: string) =>
  Effect.gen(function* () {
    yield* write(org, deploy(number), `github.deployment.${status}`);
    yield* link(org, deploy(number), pr(1), "ships");
  });

it.live(workLayer)("work list", (test) => {
  test.effect("derives each board state from what the work holds", () =>
    Effect.gen(function* () {
      const org = "org_list_boards";
      yield* stamp(org, ticket(1));
      yield* stamp(org, ticket(2), { state: "In Progress" });
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(2), merged);
      yield* stamp(org, pr(3), merged);
      yield* stamp(org, pr(4), merged);
      yield* stamp(org, pr(5), merged);
      yield* stamp(org, ticket(3));
      yield* stamp(org, pr(6), { state: "open" });
      yield* write(org, deploy(1), "github.deployment.success");
      yield* link(org, deploy(1), pr(2), "ships");
      yield* write(org, deploy(2), "github.deployment.failure");
      yield* link(org, deploy(2), pr(3), "ships");
      yield* write(org, deploy(3), "github.deployment.error");
      yield* link(org, deploy(3), pr(4), "ships");
      yield* write(org, deploy(4), "github.deployment.success");
      yield* link(org, deploy(4), pr(4), "ships");
      yield* write(org, deploy(5), "github.deployment.created");
      yield* link(org, deploy(5), pr(5), "ships");
      yield* link(org, pr(6), ticket(3));
      yield* derive(org, 0);
      expect(yield* everything(org)).toEqual({
        "ENG-1": "todo",
        "ENG-2": "in_progress",
        "app#1": "in_review",
        "app#2": "shipped",
        "app#3": "deploy_failed",
        "app#4": "shipped",
        "app#5": "shipped",
        "ENG-3": "in_review",
      });
    })
  );

  test.effect("a later failed deploy outranks an earlier success", () =>
    Effect.gen(function* () {
      const org = "org_list_regress";
      yield* stamp(org, pr(1), merged);
      yield* shipOne(org, 1, "success");
      yield* shipOne(org, 2, "failure");
      yield* derive(org, 0);
      expect(yield* everything(org)).toEqual({ "app#1": "deploy_failed" });
    })
  );

  test.effect("names an item by its anchor's latest event", () =>
    Effect.gen(function* () {
      const org = "org_list_title";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(1), { state: "merged" });
      yield* derive(org, 0);
      const page = yield* workList(org, { limit: 10 });
      const [first] = page.items;
      const view = yield* work(org, first?.item.id ?? "");
      const latest = view.events.filter((e) => e.subject === pr(1)).at(-1);
      expect(first?.key).toBe("app#1");
      expect(first?.title).toBe(latest?.title ?? "");
      expect(view.key).toBe(first?.key);
      expect(view.title).toBe(first?.title);
      expect(view.board).toBe(first?.board);
    })
  );

  test.effect("pages newest first without gaps or repeats", () =>
    Effect.gen(function* () {
      const org = "org_list_paging";
      for (const n of [1, 2, 3, 4, 5]) {
        yield* stamp(org, pr(n), { state: "open" }, undefined, {
          at: minutesAgo(10 - n),
        });
      }
      yield* derive(org, 0);
      const whole = yield* workList(org, { limit: 100 });
      const seen: string[] = [];
      let cursor: string | null | undefined;
      do {
        const page = yield* workList(org, {
          limit: 2,
          ...(cursor ? { cursor } : {}),
        });
        seen.push(...page.items.map(({ key }) => key));
        cursor = page.nextCursor;
      } while (cursor);
      expect(whole.nextCursor).toBeNull();
      expect(seen).toEqual(["app#5", "app#4", "app#3", "app#2", "app#1"]);
      expect(seen).toEqual(whole.items.map(({ key }) => key));
    })
  );

  test.effect("hides items whose source is disabled", () =>
    Effect.gen(function* () {
      const org = "org_list_visible";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(2), { state: "open" }, "src_hidden");
      yield* derive(org, 0);
      expect(Object.keys(yield* everything(org)).toSorted()).toEqual([
        "app#1",
        "app#2",
      ]);
      yield* setSourceEnabled(org, "src_hidden", false);
      expect(yield* everything(org)).toEqual({ "app#1": "in_review" });
    })
  );

  test.effect("lists a merged item once under the older anchor", () =>
    Effect.gen(function* () {
      const org = "org_list_merged";
      yield* stamp(org, ticket(1));
      yield* stamp(org, pr(1), { state: "open" });
      const cursor = yield* derive(org, 0);
      expect(Object.keys(yield* everything(org)).toSorted()).toEqual([
        "ENG-1",
        "app#1",
      ]);
      yield* link(org, pr(1), ticket(1));
      yield* derive(org, cursor);
      const page = yield* workList(org, { limit: 10 });
      expect(boards(page)).toEqual({ "ENG-1": "in_review" });
      expect(page.items[0]?.item.mergedInto).toBeUndefined();
    })
  );

  test.effect("filters by board, person and last activity", () =>
    Effect.gen(function* () {
      const org = "org_list_filters";
      const alex = "slack:user:u1";
      yield* assignActor(org, alex, "per_alex");
      yield* stamp(org, pr(1), { state: "open" }, undefined, {
        actor: alex,
        at: minutesAgo(300),
      });
      yield* stamp(org, pr(2), { state: "open" }, "src_other", {
        actor: "slack:user:u2",
        at: minutesAgo(200),
      });
      yield* stamp(org, ticket(1), {}, undefined, {
        actor: alex,
        at: minutesAgo(100),
      });
      yield* derive(org, 0);
      const keys = (query: Parameters<typeof workList>[1]) =>
        workList(org, query).pipe(
          Effect.map((page) => page.items.map(({ key }) => key))
        );
      expect(yield* keys({ board: "in_review", limit: 10 })).toEqual([
        "app#2",
        "app#1",
      ]);
      expect(yield* keys({ board: "todo", limit: 10 })).toEqual(["ENG-1"]);
      expect(yield* keys({ person: "per_alex", limit: 10 })).toEqual([
        "ENG-1",
        "app#1",
      ]);
      expect(
        yield* keys({
          person: "per_alex",
          board: "in_review",
          limit: 10,
        })
      ).toEqual(["app#1"]);
      expect(
        yield* keys({
          from: minutesAgo(250),
          to: minutesAgo(150),
          limit: 10,
        })
      ).toEqual(["app#2"]);
      const summary = (yield* workList(org, { person: "per_alex", limit: 10 }))
        .items[0];
      expect(summary?.people).toEqual([
        { actor: ActorKey.make(alex), person: PersonId.make("per_alex") },
      ]);
      expect(summary?.kinds).toEqual(["work"]);
    })
  );

  test.effect(
    "an unlinked author stands in as their account until linked",
    () =>
      Effect.gen(function* () {
        const org = "org_list_unlinked";
        const author = ActorKey.make("github:user:og2701");
        yield* stamp(org, pr(1), { state: "open" }, undefined, {
          actor: author,
        });
        yield* write(org, pr(1), "github.check.completed", {}, undefined, {
          actor: "github:bot:vercel",
        });
        yield* derive(org, 0);
        const people = workList(org, { limit: 10 }).pipe(
          Effect.map((page) => page.items[0]?.people)
        );
        expect(yield* people).toEqual([{ actor: author }]);
        yield* assignActor(org, author, "per_og");
        expect(yield* people).toEqual([
          { actor: author, person: PersonId.make("per_og") },
        ]);
      })
  );

  test.effect(
    "a person's accounts collapse into one entry, busiest first",
    () =>
      Effect.gen(function* () {
        const org = "org_list_collapse";
        const [slack, github, guest] = [
          "slack:user:T1:U1",
          "github:user:jo",
          "github:user:guest",
        ].map((actor) => ActorKey.make(actor));
        yield* assignActor(org, slack, "per_jo");
        yield* assignActor(org, github, "per_jo");
        yield* stamp(org, pr(1), { state: "open" }, undefined, {
          actor: guest,
        });
        for (const actor of [slack, github, github]) {
          yield* write(org, pr(1), "github.review.submitted", {}, undefined, {
            actor,
          });
        }
        yield* derive(org, 0);
        const page = yield* workList(org, { limit: 10 });
        expect(page.items[0]?.people).toEqual([
          { actor: github, person: PersonId.make("per_jo") },
          { actor: guest },
        ]);
      })
  );

  test.effect("a board filter pages through sparse matches", () =>
    Effect.gen(function* () {
      const org = "org_list_sparse";
      for (const n of [1, 2, 3, 4, 5, 6]) {
        yield* stamp(
          org,
          n % 3 === 0 ? pr(n) : ticket(n),
          n % 3 === 0 ? { state: "open" } : {},
          undefined,
          { at: minutesAgo(20 - n) }
        );
      }
      yield* derive(org, 0);
      const first = yield* workList(org, { board: "in_review", limit: 1 });
      expect(first.items.map(({ key }) => key)).toEqual(["app#6"]);
      const second = yield* workList(org, {
        board: "in_review",
        limit: 1,
        cursor: first.nextCursor ?? "",
      });
      expect(second.items.map(({ key }) => key)).toEqual(["app#3"]);
      expect(second.nextCursor).toBeNull();
    })
  );

  test.effect("rejects a cursor when the filter changes", () =>
    Effect.gen(function* () {
      const org = "org_list_cursor";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(2), { state: "open" });
      yield* derive(org, 0);
      const first = yield* workList(org, { limit: 1 });
      const rejected = yield* workList(org, {
        limit: 1,
        board: "todo",
        cursor: first.nextCursor ?? "",
      }).pipe(Effect.flip);
      expect(rejected._tag).toBe("CursorRejected");
    })
  );
});
