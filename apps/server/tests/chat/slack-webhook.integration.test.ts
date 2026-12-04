import { expect } from "bun:test";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { Database } from "@avazal/db/client";
import { chatConversation, chatDelivery, chatMessage } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  callbackOf,
  FUZZ_SEED,
  mutatedEvent,
  weirdValue,
} from "@avazal/slack/testing/fuzz/delivery-arbitraries";
import { queueBacklog, TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { and, eq, like } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import fc from "fast-check";
import { makeFetch } from "../../src/app";
import { MailWorkerLive } from "../../src/worker/worker-live";
import { apiWithoutWorker } from "../api-client";
import {
  API_ORIGIN,
  TEST_SLACK_SIGNING_SECRET,
} from "../worker/worker-harness";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const EVENTS_URL = `${API_ORIGIN}/webhooks/slack/events`;

const ChatWorkerHarness = Layer.mergeAll(
  ChatAccountsLive,
  ChatStoreLive,
  MailWorkerLive
).pipe(Layer.provideMerge(apiWithoutWorker()));

type Fetch = Effect.Effect.Success<typeof makeFetch>;

const post = (fetch: Fetch, rawBody: string, headers: Record<string, string>) =>
  Effect.promise(async () => {
    const response = await fetch(
      new Request(EVENTS_URL, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: rawBody,
      })
    );
    return { status: response.status, body: await response.text() };
  });

const signedAt = (rawBody: string, seconds: number) => {
  const timestamp = String(seconds);
  return {
    "x-slack-request-timestamp": timestamp,
    "x-slack-signature": signBody(
      TEST_SLACK_SIGNING_SECRET,
      timestamp,
      rawBody
    ),
  };
};

const deliver = (
  fetch: Fetch,
  rawBody: string,
  headers: Record<string, string> = {}
) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    post(fetch, rawBody, {
      ...signedAt(rawBody, Math.floor(now / 1000)),
      ...headers,
    })
  );

const RETRY = {
  "x-slack-retry-num": "1",
  "x-slack-retry-reason": "http_timeout",
};

const messageCount = (workspaceId: ChatWorkspaceId, ts: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, SLACK.general),
            eq(chatMessage.externalId, ts)
          )
        )
    )
  ).pipe(Effect.map((rows) => rows.length));

const claims = (key: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatDelivery.deliveryId })
        .from(chatDelivery)
        .where(like(chatDelivery.deliveryId, key))
    )
  ).pipe(Effect.map((rows) => rows.length));

const landed = (workspaceId: ChatWorkspaceId, ts: string) =>
  eventually(messageCount(workspaceId, ts), (n) => n > 0);

const settled = Effect.flatMap(TestQueue, (queue) =>
  eventually(queueBacklog(queue), (backlog) => backlog === 0, 30_000)
);

const message = (ts: string, eventId: string) =>
  JSON.stringify(
    callbackOf(
      {
        type: "message",
        channel: SLACK.general,
        user: SLACK.bob,
        ts,
        event_ts: ts,
        text: "still flowing",
      },
      { teamId: SLACK.team, eventId }
    )
  );

it.live(ChatWorkerHarness, 180_000)("slack webhook", (it) => {
  it.effect(
    "signed garbage never fails the webhook and live events keep landing",
    () =>
      Effect.gen(function* () {
        const fetch = yield* makeFetch;
        const { workspaceId } = yield* connectSlack("wh-fuzz");
        const bodies = fc.sample(
          fc.oneof(
            fc.string({ unit: "binary", maxLength: 300 }),
            weirdValue.map((value) => JSON.stringify(value)),
            fc
              .tuple(mutatedEvent, fc.nat())
              .map(([event, n]) =>
                JSON.stringify(
                  callbackOf(event, { teamId: SLACK.team, eventId: `Ev0F${n}` })
                )
              )
          ),
          { seed: FUZZ_SEED, numRuns: 150 }
        );
        const statuses = new Set<number>();
        for (const body of bodies) {
          statuses.add((yield* deliver(fetch, body)).status);
        }
        expect([...statuses]).toEqual([200]);

        const ts = "1792930000.000100";
        expect((yield* deliver(fetch, message(ts, "Ev0LIVE"))).status).toBe(
          200
        );
        expect(yield* landed(workspaceId, ts)).toBe(1);
      }).pipe(Effect.scoped)
  );

  it.effect("a Slack retry is acked and applied once", () =>
    Effect.gen(function* () {
      const fetch = yield* makeFetch;
      const { workspaceId } = yield* connectSlack("wh-retry");
      const ts = "1792930003.000100";
      const body = message(ts, "Ev0RETRY");
      const responses = [
        yield* deliver(fetch, body),
        yield* deliver(fetch, body, RETRY),
        yield* deliver(fetch, body, { ...RETRY, "x-slack-retry-num": "2" }),
      ];
      expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
      expect(yield* landed(workspaceId, ts)).toBe(1);
      yield* settled;
      expect(yield* deliver(fetch, body, RETRY)).toMatchObject({
        status: 200,
      });
      expect(yield* messageCount(workspaceId, ts)).toBe(1);
      expect(yield* claims(`${workspaceId}:Ev0RETRY`)).toBe(1);
    }).pipe(Effect.scoped)
  );

  it.effect("bad signatures, replays and oversized bodies are refused", () =>
    Effect.gen(function* () {
      const fetch = yield* makeFetch;
      const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
      const body = message("1792930001.000100", "Ev0REPLAY");
      const statusOf = (rawBody: string, headers: Record<string, string>) =>
        Effect.map(
          post(fetch, rawBody, headers),
          (response) => response.status
        );
      expect([
        yield* statusOf(body, {}),
        yield* statusOf(body, signedAt(`${body} `, now)),
        yield* statusOf(body, signedAt(body, now - 301)),
        yield* statusOf(body, {
          ...signedAt(body, now),
          "x-slack-request-timestamp": "nope",
        }),
      ]).toEqual([401, 401, 401, 401]);
      const huge = JSON.stringify(
        callbackOf(
          {
            type: "message",
            channel: SLACK.general,
            user: SLACK.bob,
            ts: "1792930002.000100",
            text: "x".repeat(4 * 1024 * 1024),
          },
          { teamId: SLACK.team, eventId: "Ev0HUGE" }
        )
      );
      expect(yield* statusOf(huge, signedAt(huge, now))).toBe(400);
      expect(yield* claims("%:Ev0REPLAY")).toBe(0);
      expect(yield* claims("%:Ev0HUGE")).toBe(0);
    }).pipe(Effect.scoped)
  );
});

it.live(ChatApiHarness, 120_000)("slack webhook ack", (it) => {
  it.effect("acks once the event is claimed and queued, before any apply", () =>
    Effect.gen(function* () {
      const fetch = yield* makeFetch;
      const { workspaceId } = yield* connectSlack("wh-ack");
      const ts = "1792930004.000100";
      expect((yield* deliver(fetch, message(ts, "Ev0ACK"))).status).toBe(200);
      expect(yield* claims(`${workspaceId}:Ev0ACK`)).toBe(1);
      expect(yield* messageCount(workspaceId, ts)).toBe(0);
      expect(yield* queueBacklog(yield* TestQueue)).toBeGreaterThan(0);
    }).pipe(Effect.scoped)
  );
});
