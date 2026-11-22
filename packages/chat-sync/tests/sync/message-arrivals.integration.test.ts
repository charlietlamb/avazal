import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import {
  connect,
  drainJobs,
  harness,
  signed,
  takeArrivals,
} from "../harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;

const receive = (envelope: unknown) =>
  Effect.gen(function* () {
    const ingest = yield* ChatIngest;
    return yield* ingest.receive(
      SLACK_PROVIDER_ID,
      signed(envelope, yield* Clock.currentTimeMillis),
      { trusted: false }
    );
  });

it.live(harness(true), 60_000)("message arrivals", (it) => {
  it.effect(
    "backfill and history announce nothing, a live post announces once and its edit does not",
    () =>
      Effect.gen(function* () {
        yield* takeArrivals;
        const linked = yield* connect("arrivals_live", alice);
        const backfilled = yield* drainJobs();
        const afterBackfill = yield* takeArrivals;

        const fake = yield* SlackFake;
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({
          channel: general,
          user: bob,
          text: "is the export still broken for anyone else?",
        });
        yield* receive(posted.envelope);
        const live = yield* takeArrivals;

        yield* receive(
          yield* fake.edit({
            channel: general,
            ts: posted.ts,
            text: "is the CSV export still broken for anyone else?",
          })
        );
        const edited = yield* takeArrivals;

        expect(backfilled).toContain("ChatBackfill");
        expect(afterBackfill).toEqual([]);
        expect(
          live.map(({ message, organizationId }) => [
            message.id,
            organizationId,
          ])
        ).toEqual([[posted.ts, linked.organizationId]]);
        expect(edited).toEqual([]);
      })
  );
});
