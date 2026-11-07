import { expect } from "bun:test";
import { CalendarSync } from "@avazal/calendar/services/calendar-sync";
import { Database } from "@avazal/db/client";
import { calendarCalendar, mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { ReceiveMessageCommand } from "@aws-sdk/client-sqs";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { PushVerifier } from "../../src/adapters/push-verifier";
import { makeFetch } from "../../src/app";
import {
  CALENDAR_WEBHOOK,
  connectWithSession,
  ServicesHarness,
} from "../worker/worker-harness";

const push = (
  fetch: (request: Request) => Response | Promise<Response>,
  headers: Record<string, string>
) =>
  Effect.promise(async () => {
    const response = await fetch(
      new Request(CALENDAR_WEBHOOK, {
        method: "POST",
        headers: {
          "x-goog-resource-id": "resource-1",
          "x-goog-resource-state": "exists",
          ...headers,
        },
      })
    );
    return response.status;
  });

const calendarJobs = Effect.gen(function* () {
  const { client, queueUrl } = yield* TestQueue;
  const received = yield* Effect.promise(() =>
    client.send(
      new ReceiveMessageCommand({
        QueueUrl: queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 1,
        VisibilityTimeout: 30,
      })
    )
  );
  const jobs = (received.Messages ?? []).map(
    (message) => JSON.parse(message.Body ?? "{}") as Record<string, unknown>
  );
  return [
    ...new Set(
      jobs
        .filter((job) => String(job._tag).startsWith("Calendar"))
        .map((job) => JSON.stringify(job))
    ),
  ].map((job) => JSON.parse(job) as Record<string, unknown>);
});

const serve = (fetch: (request: Request) => Response | Promise<Response>) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({ port: Number(new URL(CALENDAR_WEBHOOK).port), fetch })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );

const GmailPushAccepted = Layer.succeed(
  PushVerifier,
  PushVerifier.of({ verify: () => Effect.void })
);

it.live(GmailPushAccepted.pipe(Layer.provideMerge(ServicesHarness)), 60_000)(
  "calendar webhook",
  (it) => {
    it.effect(
      "a real channel push enqueues one CalendarSync; forged and unknown pushes get 200 and nothing",
      () =>
        Effect.gen(function* () {
          const fetch = yield* makeFetch;
          yield* serve(fetch);
          const fake = yield* GmailFake;
          const { accountId } = yield* connectWithSession("cal-hook");
          const db = yield* Database;
          yield* Effect.promise(() =>
            db
              .update(mailAccount)
              .set({ status: "Live" })
              .where(eq(mailAccount.id, accountId))
          );
          yield* (yield* CalendarSync).backfill(accountId);
          const [calendar] = yield* Effect.promise(() =>
            db
              .select()
              .from(calendarCalendar)
              .where(eq(calendarCalendar.accountId, accountId))
          );
          expect(calendar?.channelId).toStartWith(`${accountId}-`);
          yield* calendarJobs;

          yield* fake.calendar.notify(calendar?.googleId ?? "");
          yield* fake.calendar.flushNotifications();
          const delivered = yield* calendarJobs;

          const forged = yield* push(fetch, {
            "x-goog-channel-id": calendar?.channelId ?? "",
            "x-goog-channel-token": "not-the-token",
          });
          const tokenless = yield* push(fetch, {
            "x-goog-channel-id": calendar?.channelId ?? "",
          });
          const unknown = yield* push(fetch, {
            "x-goog-channel-id": `${accountId}-gone`,
            "x-goog-channel-token": "whatever",
          });

          expect(delivered).toEqual([
            { _tag: "CalendarSync", accountId, calendarId: calendar?.googleId },
          ]);
          expect([forged, tokenless, unknown]).toEqual([200, 200, 200]);
          expect(yield* calendarJobs).toEqual([]);
        }).pipe(Effect.scoped)
    );
  }
);
