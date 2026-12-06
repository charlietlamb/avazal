import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { Directory } from "../../src/api/directory";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import { LinkMarker } from "../../src/links/jobs/link-marker";
import { ExtractLinksLive } from "../../src/links/jobs/store/extract-links-live";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import { LinkMarkerLive } from "../../src/links/jobs/store/link-marker-live";
import type { LinkJudge } from "../../src/links/judge/link-judge";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { NoJudge } from "./test-judge";
import { execute } from "./test-store";

export const linkerWith = (judge: Layer.Layer<LinkJudge | Directory>) =>
  LinkMarkerLive.pipe(
    Layer.provideMerge(
      LinkJobsLive.pipe(
        Layer.provide(
          Layer.mergeAll(
            ExtractLinksLive.pipe(
              Layer.provide(Layer.mergeAll(LinkModelLive, judge))
            ),
            LinkModelLive,
            IntakeLimitsLive
          )
        )
      )
    )
  );

export const linkerServices = linkerWith(NoJudge);

export const linkUp = (org: string) =>
  Effect.gen(function* () {
    yield* Effect.flatMap(LinkMarker, (marker) => marker.catchUp);
    yield* execute(
      sql`update ledger.link_jobs set due_at = now() - interval '1 second' where org_id = ${org}`
    );
    yield* Effect.flatMap(LinkJobs, (jobs) => jobs.runOnce);
  }).pipe(Effect.orDie);
