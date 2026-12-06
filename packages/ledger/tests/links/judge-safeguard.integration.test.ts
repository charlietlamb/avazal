import { expect } from "bun:test";
import { Jev } from "@avazal/jev/jev";
import { makeJevMemory } from "@avazal/jev/jev-memory";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { Directory } from "../../src/api/directory";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import { LinkMarker } from "../../src/links/jobs/link-marker";
import { ExtractLinksLive } from "../../src/links/jobs/store/extract-links-live";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import { LinkMarkerLive } from "../../src/links/jobs/store/link-marker-live";
import { LinkJudge } from "../../src/links/judge/link-judge";
import { makeLinkJudge } from "../../src/links/judge/link-judge-live";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { EventStoreLive } from "../../src/store/event-store-live";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { live, note } from "../support/notes";
import {
  append,
  execute,
  rows,
  seedSource,
  withStore,
} from "../support/test-store";

const SOURCE = "src_safeguard";
const jev = makeJevMemory((request) =>
  Object.fromEntries(Object.keys(request.questions).map((name) => [name, 0.91]))
);

const judge = Layer.effect(
  LinkJudge,
  Effect.flatMap(Jev, (client) =>
    Effect.asSome(makeLinkJudge(client, "jev-memory"))
  )
).pipe(Layer.provide(Layer.mergeAll(jev.layer, JevMeterLive)));

const NoDirectory = Layer.succeed(
  Directory,
  Directory.of({
    role: () => Effect.succeedNone,
    members: () => Effect.succeed({ items: [] }),
    settings: () => Effect.die("unused"),
    apps: () => Effect.die("unused"),
  })
);

const layer = withStore(
  Layer.merge(
    EventStoreLive,
    LinkMarkerLive.pipe(
      Layer.provideMerge(
        LinkJobsLive.pipe(
          Layer.provide(
            Layer.mergeAll(
              ExtractLinksLive.pipe(
                Layer.provide(Layer.mergeAll(LinkModelLive, judge, NoDirectory))
              ),
              LinkModelLive,
              IntakeLimitsLive
            )
          )
        )
      )
    )
  )
);

const thread = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    const post = (subject: string, title: string, text: string) =>
      append(org, live(SOURCE, [note(subject, { subject, title, text })]));
    yield* post(
      "github:acme/app/pull/7",
      "Round checkout totals once at the end",
      "fixes the off by one cent total in checkout"
    );
    yield* post(
      "slack:C1:1.000",
      "Message in #eng",
      "the checkout total is a cent off again for EUR carts"
    );
    yield* Effect.flatMap(LinkMarker, (marker) => marker.catchUp);
    yield* execute(
      sql`update ledger.link_jobs set due_at = now() - interval '1 second' where org_id = ${org}`
    );
    yield* Effect.flatMap(LinkJobs, (jobs) => jobs.runOnce);
  }).pipe(Effect.orDie);

interface Job {
  readonly reason: string | null;
  readonly state: string;
}

interface Usage {
  readonly quantity: number;
  readonly reserved: number;
  readonly spent: number;
}

const jobsOf = (org: string) =>
  rows<Job>(
    sql`select state, reason from ledger.link_jobs where org_id = ${org} and state <> 'pending'`
  );

const usageOf = (org: string) =>
  rows<Usage>(
    sql`select quantity::int, reserved_usd::float8 as reserved, spent_usd::float8 as spent from ledger.usage where org_id = ${org} and meter = 'links'`
  ).pipe(Effect.map((found) => Option.fromNullable(found[0])));

it.live(layer)("judge spend safeguard", (test) => {
  test.effect(
    "a reservation over the safeguard records skipped: safeguard without calling Jev",
    () =>
      Effect.gen(function* () {
        const org = "org_safeguard_over";
        jev.reset();
        yield* execute(
          sql`insert into ledger.usage (org_id, day, meter, safeguard_usd) values (${org}, current_date, 'links', 0)`
        );
        yield* thread(org);
        expect(jev.calls()).toEqual([]);
        expect(yield* jobsOf(org)).toContainEqual({
          state: "skipped",
          reason: "safeguard",
        });
        expect(yield* usageOf(org)).toEqual(
          Option.some({ quantity: 0, reserved: 0, spent: 0 })
        );
      })
  );

  test.effect(
    "a reservation under the safeguard calls Jev and settles its cost",
    () =>
      Effect.gen(function* () {
        const org = "org_safeguard_under";
        jev.reset();
        yield* thread(org);
        expect(jev.calls().length).toBeGreaterThan(0);
        expect((yield* jobsOf(org)).every((job) => job.state === "done")).toBe(
          true
        );
        const usage = Option.getOrThrow(yield* usageOf(org));
        expect(usage.quantity).toBe(jev.calls().length);
        expect(usage.reserved).toBe(0);
        expect(usage.spent).toBeGreaterThan(0);
      })
  );
});
