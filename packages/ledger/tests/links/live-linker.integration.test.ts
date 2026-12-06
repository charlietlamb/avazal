import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import { LinkMarker } from "../../src/links/jobs/link-marker";
import { ExtractLinksLive } from "../../src/links/jobs/store/extract-links-live";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import { LinkMarkerLive } from "../../src/links/jobs/store/link-marker-live";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, note } from "../support/notes";
import { NoJudge } from "../support/test-judge";
import {
  append,
  execute,
  rows,
  seedSource,
  withStore,
} from "../support/test-store";

const SOURCE = "src_linker";
const PR = "github:acme/app/pull/7";
const ISSUE = "linear:ENG-42";

const linkerLayer = withStore(
  Layer.merge(
    EventStoreLive,
    LinkMarkerLive.pipe(
      Layer.provideMerge(
        LinkJobsLive.pipe(
          Layer.provide(
            Layer.mergeAll(
              ExtractLinksLive.pipe(
                Layer.provide(Layer.mergeAll(LinkModelLive, NoJudge))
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

interface EdgeRow {
  readonly from_subject: string;
  readonly rel: string;
  readonly to_ref: string;
}

const edgesOf = (org: string) =>
  rows<EdgeRow>(sql`
    select coalesce(e.subject, g.from_ref) as from_subject, g.rel, g.to_ref
    from ledger.edges g
    left join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org} and g.tier = 'extracted' and g.until_seq is null
    order by from_subject, g.to_ref`);

const post = (
  org: string,
  subject: string,
  options: { text?: string; replyTo?: string } = {}
) =>
  append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        title: subject,
        ...(options.text ? { text: options.text } : {}),
        refs: options.replyTo
          ? [{ to: options.replyTo, rel: "replies_to" }]
          : [],
      }),
    ])
  );

const link = (org: string) =>
  Effect.gen(function* () {
    yield* Effect.flatMap(LinkMarker, (marker) => marker.catchUp);
    yield* execute(
      sql`update ledger.link_jobs set due_at = now() - interval '1 second' where org_id = ${org}`
    );
    yield* Effect.flatMap(LinkJobs, (jobs) => jobs.runOnce);
  }).pipe(Effect.orDie);

it.live(linkerLayer)("live linker", (test) => {
  test.effect("a Slack message naming a PR URL links to the PR", () =>
    Effect.gen(function* () {
      const org = "org_linker_url";
      yield* seedSource(org, SOURCE);
      yield* post(org, PR);
      yield* post(org, "slack:C1/1.000", {
        text: "can someone review https://github.com/acme/app/pull/7",
      });
      yield* post(org, "slack:C1/2.000", { text: "lunch?" });
      yield* link(org);
      expect(yield* edgesOf(org)).toEqual([
        { from_subject: "slack:C1/1.000", rel: "mentions", to_ref: PR },
      ]);
      const jobs = yield* rows<{ state: string }>(
        sql`select state from ledger.link_jobs where org_id = ${org}`
      );
      expect(jobs.every(({ state }) => state === "done")).toBe(true);
    })
  );

  test.effect("a thread reply naming a Linear issue links from the reply", () =>
    Effect.gen(function* () {
      const org = "org_linker_reply";
      yield* seedSource(org, SOURCE);
      yield* post(org, ISSUE);
      yield* post(org, "slack:C1/1.000", { text: "checkout is broken" });
      yield* link(org);
      yield* post(org, "slack:C1/2.000", {
        text: "tracking in https://linear.app/acme/issue/ENG-42",
        replyTo: "slack:C1/1.000",
      });
      yield* link(org);
      expect(yield* edgesOf(org)).toEqual([
        { from_subject: "slack:C1/2.000", rel: "mentions", to_ref: ISSUE },
      ]);
    })
  );

  test.effect("linking again writes nothing new", () =>
    Effect.gen(function* () {
      const org = "org_linker_again";
      yield* seedSource(org, SOURCE);
      yield* post(org, PR);
      yield* post(org, "slack:C1/1.000", { text: "acme/app#7 is merged" });
      yield* link(org);
      const before = yield* rows<{ total: number }>(
        sql`select count(*)::int as total from ledger.link_log where org_id = ${org}`
      );
      yield* execute(
        sql`update ledger.link_jobs set state = 'pending' where org_id = ${org}`
      );
      yield* link(org);
      expect(
        yield* rows<{ total: number }>(
          sql`select count(*)::int as total from ledger.link_log where org_id = ${org}`
        )
      ).toEqual(before);
      expect((yield* edgesOf(org)).map(({ to_ref }) => to_ref)).toEqual([PR]);
    })
  );
});
