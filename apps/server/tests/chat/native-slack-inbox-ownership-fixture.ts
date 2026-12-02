import { expect } from "bun:test";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  chatDelivery,
  chatMessage,
  nativeSlackInbox,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { and, eq } from "drizzle-orm";
import { Clock, Duration, Effect, Option } from "effect";
import { pruneExpired } from "../../../../packages/chat-sync/src/services/backfill/retention-prune";
import { openWorkspace } from "../worker/worker-harness";
import { connectSlack, SLACK } from "./chat-write-harness";
import {
  pinnedSlackDraft,
  signedDelivery,
  signedSlackRequest,
} from "./native-slack-inbox-harness";

export const ownershipDelivery = Effect.fn("ownershipDelivery")(function* (
  slug: string,
  allowed: Set<string>
) {
  const linked = yield* connectSlack(slug);
  const owner = Option.getOrThrow(yield* openWorkspace(`${slug}@acme.test`));
  const { organizationId } = owner;
  const trigger = yield* (yield* TriggerStore).insert(
    owner,
    yield* pinnedSlackDraft(linked),
    true
  );
  const db = yield* Database;
  const fake = yield* SlackFake;
  yield* fake.setAutoEvents(false);
  const root = yield* fake.post({
    channel: SLACK.general,
    user: SLACK.bob,
    text: `${slug} root`,
  });
  yield* linked.refresh(SLACK.general);
  const posted = yield* fake.reply({
    threadTs: root.ts,
    channel: SLACK.general,
    user: SLACK.bob,
    text: slug,
  });
  const rawBody = JSON.stringify(posted.envelope);
  const { workspaceId } = linked;
  const deliveryId = posted.envelope.event_id;
  const sealedPayload = yield* (yield* ingestPayloads).seal(
    { workspaceId, deliveryId },
    rawBody
  );
  const deliver = yield* signedDelivery(rawBody);
  const sync = yield* ChatSync;
  const ingest = yield* ChatIngest;
  const receiveDirect = signedSlackRequest(rawBody).pipe(
    Effect.flatMap((request) =>
      ingest.receive("slack", request, { trusted: false })
    )
  );
  const job = {
    _tag: "ChatIngest",
    workspaceId,
    provider: "slack",
    deliveryId,
    sealedPayload,
  } as const;
  const markerKey = and(
    eq(chatDelivery.provider, "slack"),
    eq(chatDelivery.deliveryId, `${workspaceId}:${deliveryId}`)
  );
  const markers = Effect.promise(() =>
    db.select().from(chatDelivery).where(markerKey)
  );
  const messages = Effect.promise(() =>
    db
      .select()
      .from(chatMessage)
      .where(
        and(
          eq(chatMessage.conversationId, linked.conversationOf(SLACK.general)),
          eq(chatMessage.externalId, posted.ts)
        )
      )
  );
  const entries = Effect.promise(() =>
    db
      .select()
      .from(nativeSlackInbox)
      .where(
        and(
          eq(nativeSlackInbox.workspaceId, workspaceId),
          eq(nativeSlackInbox.deliveryId, deliveryId)
        )
      )
  );
  const runs = Effect.promise(() =>
    db
      .select()
      .from(agentRun)
      .where(eq(agentRun.organizationId, organizationId))
  );
  const stampMarker = (age: Duration.DurationInput) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      yield* Effect.promise(() =>
        db
          .update(chatDelivery)
          .set({ receivedAt: new Date(now - Duration.toMillis(age)) })
          .where(markerKey)
      );
      return now;
    });
  const pruneMarkers = Effect.gen(function* () {
    const now = yield* stampMarker("26 hours");
    const pruned = yield* Effect.promise(() => pruneExpired(db, now));
    expect(pruned.deliveries).toBeGreaterThan(0);
    expect(yield* markers).toEqual([]);
  });

  allowed.delete(organizationId);
  expect((yield* deliver).status).toBe(200);
  expect(yield* markers).toHaveLength(1);
  yield* stampMarker("1 hour");
  expect(yield* entries).toEqual([]);

  return {
    organizationId,
    trigger,
    deliver,
    entries,
    markers,
    messages,
    pruneMarkers,
    rawBody,
    receiveDirect,
    job,
    runLegacy: sync.handle(job),
    runs,
  };
});
