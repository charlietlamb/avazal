import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { DateTime, Effect } from "effect";
import { MAX_WORK_EVENTS } from "../../src/schema/work-get";
import { append, seedSource, work } from "../support/test-store";
import {
  derive,
  link,
  message,
  pr,
  stamp,
  workLayer,
  write,
} from "./work-support";

const SOURCE = "src_large";
const BATCH = 100;

const comments = (org: string, batch: number) =>
  append(org, {
    sourceId: SOURCE,
    mode: "live",
    items: Array.from({ length: BATCH }, (_, index) => ({
      refTier: "asserted",
      basis: "writer",
      event: {
        type: "github.comment.created",
        subject: pr(1),
        title: `comment ${batch}.${index}`,
        refs: [],
        data: {},
        occurredAt: new Date(
          Date.UTC(2026, 11, 2, batch, 0, index)
        ).toISOString(),
      },
    })),
  });

it.live(workLayer)("large chains", (test) => {
  test.effect(
    "a chain past the event cap keeps its start and newest and pages the rest",
    () =>
      Effect.gen(function* () {
        const org = "org_work_large";
        yield* seedSource(org, SOURCE);
        yield* stamp(org, pr(1), { state: "open" }, undefined, {
          at: "2026-12-01T00:00:00Z",
        });
        for (let batch = 0; batch < 5; batch += 1) {
          yield* comments(org, batch);
        }
        yield* stamp(org, pr(1), { state: "merged" }, undefined, {
          at: "2026-12-03T00:00:00Z",
        });
        yield* derive(org, 0);
        const view = yield* work(org, pr(1));
        expect(view.eventCount).toBe(502);
        expect(view.events).toHaveLength(MAX_WORK_EVENTS);
        expect(String(view.events.at(0)?.type)).toBe(
          "github.pull_request.opened"
        );
        expect(String(view.events.at(-1)?.type)).toBe(
          "github.pull_request.merged"
        );
        expect(view.board).toBe("shipped");
        const times = view.events.map((event) =>
          DateTime.formatIso(event.occurredAt)
        );
        expect(times).toEqual(times.toSorted());
        expect(times[1]).toBe(
          new Date(Date.UTC(2026, 11, 2, 0, 0, 2)).toISOString()
        );
        const earlier = yield* work(org, pr(1), "concise", 1);
        expect(earlier.events).toHaveLength(MAX_WORK_EVENTS);
        expect(String(earlier.events.at(0)?.title)).toBe("comment 0.0");
        expect(String(earlier.events.at(1)?.title)).toBe("comment 0.1");
        const rest = yield* work(org, pr(1), "concise", 1 + MAX_WORK_EVENTS);
        expect(rest.events.map((event) => String(event.type))).toEqual([
          "github.pull_request.merged",
        ]);
      })
  );

  test.effect(
    "a chain past the event cap keeps its anchor's opening event when a linked event came first",
    () =>
      Effect.gen(function* () {
        const org = "org_work_large_lead";
        yield* seedSource(org, SOURCE);
        yield* write(org, message(1), "slack.message.posted", {}, undefined, {
          at: "2026-11-30T00:00:00Z",
        });
        yield* stamp(org, pr(1), { state: "open" }, undefined, {
          at: "2026-12-01T00:00:00Z",
        });
        for (let batch = 0; batch < 5; batch += 1) {
          yield* comments(org, batch);
        }
        yield* link(org, message(1), pr(1), "discusses");
        yield* derive(org, 0);
        const view = yield* work(org, pr(1));
        expect(view.eventCount).toBe(502);
        expect(view.events).toHaveLength(MAX_WORK_EVENTS);
        expect(view.events.slice(0, 2).map((event) => event.subject)).toEqual([
          message(1),
          pr(1),
        ]);
        expect(String(view.events.at(1)?.type)).toBe(
          "github.pull_request.opened"
        );
        expect(String(view.events.at(-1)?.title)).toBe("comment 4.99");
        const earlier = yield* work(org, pr(1), "concise", 2);
        expect(String(earlier.events.at(0)?.title)).toBe("comment 0.0");
      })
  );
});
