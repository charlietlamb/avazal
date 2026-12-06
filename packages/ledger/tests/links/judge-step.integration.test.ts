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
import { scriptedJudge } from "../support/test-judge";
import {
  append,
  execute,
  rows,
  seedSource,
  withStore,
} from "../support/test-store";

const SOURCE = "src_judge";
const CHECKOUT = "github:acme/app/pull/7";
const INVOICE = "github:acme/app/pull/8";
const TICKET = "linear:ENG-42";

interface Card {
  readonly title: string;
}

const aboutCheckout = (card: Card) =>
  card.title.toLowerCase().includes("checkout");

const judge = scriptedJudge((state) => {
  const { source, candidates } = state as {
    source: Card;
    candidates: Record<string, Card>;
  };
  return Object.fromEntries(
    Object.entries(candidates).map(([name, card]) => [
      name,
      aboutCheckout(source) && aboutCheckout(card) ? 0.91 : 0.08,
    ])
  );
});

const layer = withStore(
  Layer.merge(
    EventStoreLive,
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
    )
  )
);

const post = (
  org: string,
  subject: string,
  fields: { title?: string; text?: string; replyTo?: string }
) =>
  append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        title: fields.title ?? subject,
        ...(fields.text ? { text: fields.text } : {}),
        refs: fields.replyTo ? [{ to: fields.replyTo, rel: "replies_to" }] : [],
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

interface Judged {
  readonly confidence: number;
  readonly from_subject: string;
  readonly rel: string;
  readonly tier: string;
  readonly to_ref: string;
}

const judgedOf = (org: string) =>
  rows<Judged>(sql`
    select coalesce(e.subject, g.from_ref) as from_subject, g.rel, g.to_ref, g.tier, g.confidence
    from ledger.edges g
    left join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org} and g.tier in ('inferred', 'auto') and g.until_seq is null
    order by from_subject, g.to_ref`);

it.live(layer)("judge step", (test) => {
  test.effect(
    "a vague thread the judge is confident about joins the work it discusses",
    () =>
      Effect.gen(function* () {
        const org = "org_judge_thread";
        yield* seedSource(org, SOURCE);
        yield* post(org, CHECKOUT, {
          title: "Round checkout totals once at the end",
          text: "fixes the off by one cent total in checkout",
        });
        yield* post(org, INVOICE, {
          title: "Invoice PDF footer spacing",
          text: "tweak footer padding",
        });
        yield* post(org, "slack:C1:1.000", {
          title: "Message in #eng",
          text: "the checkout total is a cent off again for EUR carts",
        });
        yield* post(org, "slack:C1:2.000", {
          title: "Message in #eng",
          text: "mia has a fix up for it",
          replyTo: "slack:C1:1.000",
        });
        yield* link(org);
        const judged = yield* judgedOf(org);
        expect(judged).toContainEqual({
          from_subject: "slack:C1:1.000",
          rel: "discusses",
          to_ref: CHECKOUT,
          tier: "auto",
          confidence: 0.91,
        });
        expect(judged.some((row) => row.to_ref === INVOICE)).toBe(false);
      })
  );

  test.effect(
    "a PR that never names its ticket joins it when the judge is confident",
    () =>
      Effect.gen(function* () {
        const org = "org_judge_pr";
        yield* seedSource(org, SOURCE);
        yield* post(org, TICKET, {
          title: "EUR checkout totals are rounded per line",
          text: "customers see a one cent difference at checkout",
        });
        yield* post(org, CHECKOUT, {
          title: "Round checkout totals once at the end",
          text: "rounding moved to the order total",
        });
        yield* link(org);
        const judged = yield* judgedOf(org);
        expect(judged).toContainEqual({
          from_subject: CHECKOUT,
          rel: "implements",
          to_ref: TICKET,
          tier: "auto",
          confidence: 0.91,
        });
      })
  );
});
