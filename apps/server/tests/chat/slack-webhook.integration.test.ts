import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatMessage } from "@avazal/db/schema";
import { signBody } from "@avazal/slack/auth/signature";
import {
  callbackOf,
  FUZZ_SEED,
  mutatedEvent,
  weirdValue,
} from "@avazal/slack/testing/fuzz/delivery-arbitraries";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import fc from "fast-check";
import { makeFetch } from "../../src/app";
import {
  API_ORIGIN,
  TEST_SLACK_SIGNING_SECRET,
} from "../worker/worker-harness";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const EVENTS_URL = `${API_ORIGIN}/webhooks/slack/events`;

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

const deliver = (fetch: Fetch, rawBody: string) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    post(fetch, rawBody, signedAt(rawBody, Math.floor(now / 1000)))
  );

const messageCount = (ts: string) =>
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
            eq(chatConversation.externalId, SLACK.general),
            eq(chatMessage.externalId, ts)
          )
        )
    )
  ).pipe(Effect.map((rows) => rows.length));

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

it.live(ChatApiHarness, 180_000)("slack webhook", (it) => {
  it.effect(
    "signed garbage never fails the webhook and live events keep landing",
    () =>
      Effect.gen(function* () {
        const fetch = yield* makeFetch;
        yield* connectSlack("wh-fuzz");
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
        const live = message(ts, "Ev0LIVE");
        expect((yield* deliver(fetch, live)).status).toBe(200);
        expect((yield* deliver(fetch, live)).status).toBe(200);
        expect(yield* messageCount(ts)).toBe(1);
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
      expect(yield* messageCount("1792930002.000100")).toBe(0);
    }).pipe(Effect.scoped)
  );
});
