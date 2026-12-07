import { expect } from "bun:test";
import { JevError } from "@avazal/jev/jev";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { LinkJudge } from "../../src/links/judge/link-judge";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, note } from "../support/notes";
import { scriptedJudge } from "../support/test-judge";
import { linkerWith, linkUp } from "../support/test-linker";
import { append, rows, seedSource, withStore } from "../support/test-store";

const SOURCE = "src_judge_failures";
const THREAD = "slack:C1:1.000";
const PR = "github:acme/app/pull/7";
const ATTEMPTS = 5;

const outage = { left: 0 };

const confident = scriptedJudge((_, questions) =>
  Object.fromEntries(questions.map(({ name }) => [name, 0.91]))
);

const flaky = Layer.effect(
  LinkJudge,
  Effect.map(LinkJudge, (judge) =>
    Option.map(judge, (inner) => ({
      ...inner,
      decide: (...args: Parameters<typeof inner.decide>) => {
        if (outage.left > 0) {
          outage.left -= 1;
          return Effect.fail(new JevError({ reason: "timeout" }));
        }
        return inner.decide(...args);
      },
    }))
  )
).pipe(Layer.provideMerge(confident));

const layer = withStore(Layer.merge(EventStoreLive, linkerWith(flaky)));

const conversation = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    for (const [subject, text] of [
      [PR, "fixes the off by one cent total in checkout"],
      [THREAD, "the checkout total is a cent off again for EUR carts"],
    ] as const) {
      yield* append(
        org,
        live(SOURCE, [note(subject, { subject, title: "checkout", text })])
      );
    }
  });

interface JobRow {
  readonly attempts: number;
  readonly error: string | null;
  readonly finished: boolean;
  readonly later: boolean;
  readonly reason: string | null;
  readonly started: boolean;
  readonly state: string;
}

const threadJob = (org: string) =>
  rows<JobRow>(sql`
    select state, reason, error, attempts, started_at is not null as started,
      finished_at is not null as finished, due_at > now() as later
    from ledger.link_jobs where org_id = ${org} and root = ${THREAD}`).pipe(
    Effect.map(([row]) => row)
  );

const judgedTo = (org: string) =>
  rows<{ rel: string }>(sql`
    select rel from ledger.edges
    where org_id = ${org} and to_ref = ${PR} and basis like 'judge-%' and until_seq is null`);

it.live(layer)("judge failures", (test) => {
  test.effect(
    "a failed judge call is recorded and retried later instead of settling as no links",
    () =>
      Effect.gen(function* () {
        const org = "org_judge_retry";
        yield* conversation(org);
        outage.left = 2;
        yield* linkUp(org);
        expect(yield* threadJob(org)).toMatchObject({
          state: "pending",
          reason: "judge_failed",
          error: "timeout",
          attempts: 1,
          started: true,
          finished: true,
          later: true,
        });
        outage.left = 0;
        yield* linkUp(org);
        expect(yield* threadJob(org)).toMatchObject({
          state: "done",
          reason: null,
          error: null,
          attempts: 2,
        });
        expect(yield* judgedTo(org)).toHaveLength(1);
      })
  );

  test.effect(
    "a judge that keeps failing ends as judge_down, never as failed",
    () =>
      Effect.gen(function* () {
        const org = "org_judge_down";
        yield* conversation(org);
        outage.left = 100;
        for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
          yield* linkUp(org);
        }
        outage.left = 0;
        expect(yield* threadJob(org)).toMatchObject({
          state: "skipped",
          reason: "judge_down",
          error: "timeout",
          attempts: ATTEMPTS,
          finished: true,
        });
      })
  );
});
