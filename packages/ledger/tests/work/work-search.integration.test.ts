import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { workList } from "../support/test-store";
import { derive, pr, stamp, workLayer } from "./work-support";

const COUNT = 105;

const day = (offset: number) =>
  new Date(Date.UTC(2026, 11, 1, 0, 0, 0) + offset * 60_000).toISOString();

const keys = (org: string, q: string) =>
  workList(org, { q, limit: 100 }).pipe(
    Effect.map((page) => page.items.map(({ key }) => key))
  );

it.live(workLayer, 120_000)("work list text search", (test) => {
  test.effect("finds a chain older than the newest hundred", () =>
    Effect.gen(function* () {
      const org = "org_list_search";
      for (let index = 0; index < COUNT; index += 1) {
        yield* stamp(org, pr(index + 1), { state: "open" }, undefined, {
          at: day(index),
        });
      }
      yield* stamp(org, "linear:ENG-100%-done", {}, undefined, {
        at: day(-10),
      });
      yield* derive(org, 0);
      const everything = yield* workList(org, { limit: 100 });
      expect(everything.items).toHaveLength(100);
      expect(everything.items.map(({ key }) => key)).not.toContain("app#1");
      expect(yield* keys(org, "APP#1")).toContain("app#1");
      expect(yield* keys(org, " app#105 ")).toEqual(["app#105"]);
      expect(yield* keys(org, "nothing like this")).toEqual([]);
    })
  );

  test.effect("treats wildcard characters literally", () =>
    Effect.gen(function* () {
      const org = "org_list_search_wild";
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, "linear:ENG-100%-done");
      yield* stamp(org, "linear:ENG-1_a");
      yield* derive(org, 0);
      expect(yield* keys(org, "%")).toEqual(["ENG-100%-done"]);
      expect(yield* keys(org, "_")).toEqual(["ENG-1_a"]);
      expect(yield* keys(org, "\\")).toEqual([]);
    })
  );
});
