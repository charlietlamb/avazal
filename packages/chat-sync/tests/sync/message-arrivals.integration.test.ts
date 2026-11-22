import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatMessage } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import {
  connect,
  drainJobs,
  harness,
  signed,
  takeArrivals,
  takeJobs,
} from "../harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;

const storedIn = (organizationId: string, ts: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    return yield* Effect.promise(() =>
      db
        .select({ conversationId: chatMessage.conversationId })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .where(
          and(
            eq(chatMessage.organizationId, organizationId),
            eq(chatConversation.externalId, general),
            eq(chatMessage.externalId, ts)
          )
        )
    );
  });

it.live(harness(true), 60_000)("message arrivals", (it) => {
  it.effect("backfill and history never announce arrivals", () =>
    Effect.gen(function* () {
      yield* takeArrivals;
      yield* connect("arrivals_backfill", alice);
      const ran = yield* drainJobs();
      expect(ran).toContain("ChatBackfill");
      expect(ran).toContain("ChatHistoryStep");
      expect(yield* takeArrivals).toEqual([]);
    })
  );

  it.effect(
    "a live message is stored first, then announced once for labelling",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* connect("arrivals_live", alice);
        yield* drainJobs();
        yield* takeArrivals;
        const fake = yield* SlackFake;
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({
          channel: general,
          user: bob,
          text: "checkout is failing for every EU customer",
        });
        const now = yield* Clock.currentTimeMillis;
        const ingest = yield* ChatIngest;
        yield* ingest.receive(SLACK_PROVIDER_ID, signed(posted.envelope, now), {
          trusted: false,
        });
        yield* ingest.receive(
          SLACK_PROVIDER_ID,
          signed(posted.envelope, now, 1),
          { trusted: false }
        );

        const [stored] = yield* storedIn(organizationId, posted.ts);
        expect(stored).toBeDefined();
        expect(
          (yield* takeArrivals)
            .filter((arrival) => arrival.organizationId === organizationId)
            .map((arrival) => [
              arrival.conversationId,
              arrival.messageId,
              arrival.organizationId,
            ])
        ).toEqual([[stored?.conversationId, posted.ts, organizationId]]);
        yield* takeJobs;
      })
  );
});
