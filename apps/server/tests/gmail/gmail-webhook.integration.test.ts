import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import {
  PubSubSigner,
  PubSubSignerLive,
} from "@avazal/testing/aws/pubsub-signer";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { ReceiveMessageCommand } from "@aws-sdk/client-sqs";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  makePushVerifier,
  PushVerifier,
} from "../../src/adapters/push-verifier";
import { makeFetch } from "../../src/app";
import { openStream } from "../chat/realtime/chat-stream";
import {
  API_ORIGIN,
  accountState,
  connectWithSession,
  events,
  ServicesHarness,
  WorkerHarness,
} from "../worker/worker-harness";

const AUDIENCE = "https://api.avazal.com/webhooks/gmail";
const INVOKER = "gmail-push-invoker@avazal-prod.iam.gserviceaccount.com";

const SignedPush = Layer.effect(
  PushVerifier,
  Effect.map(PubSubSigner, (signer) =>
    makePushVerifier({
      jwksUrl: signer.jwksUrl,
      audience: [AUDIENCE],
      serviceAccount: INVOKER,
    })
  )
).pipe(Layer.provideMerge(PubSubSignerLive));

const push = (
  fetch: (request: Request) => Response | Promise<Response>,
  notification: object,
  authorization?: string
) =>
  Effect.promise(async () => {
    const response = await fetch(
      new Request(`${API_ORIGIN}/webhooks/gmail`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(authorization ? { authorization } : {}),
        },
        body: JSON.stringify({
          message: {
            data: Buffer.from(JSON.stringify(notification)).toString("base64"),
            messageId: "pubsub-1",
          },
          subscription: "projects/avazal-prod/subscriptions/gmail-push-sub",
        }),
      })
    );
    return response.status;
  });

const signedHeader = Effect.gen(function* () {
  const signer = yield* PubSubSigner;
  return `Bearer ${yield* signer.sign({ audience: AUDIENCE, email: INVOKER })}`;
});

const queuedJobs = Effect.gen(function* () {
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
  return (received.Messages ?? []).map(
    (message) => JSON.parse(message.Body ?? "{}") as Record<string, unknown>
  );
});

it.live(SignedPush.pipe(Layer.provideMerge(ServicesHarness)), 60_000)(
  "gmail webhook without a worker",
  (it) => {
    it.effect(
      "rejects unsigned pushes and enqueues one sync for a signed one",
      () =>
        Effect.gen(function* () {
          const fetch = yield* makeFetch;
          const { accountId } = yield* connectWithSession("hook");
          const notification = {
            emailAddress: "owner@example.com",
            historyId: 4242,
          };

          const unsigned = yield* push(fetch, notification);
          const forged = yield* push(fetch, notification, "Bearer not-a-jwt");
          const signed = yield* push(fetch, notification, yield* signedHeader);
          const jobs = yield* queuedJobs;

          expect([unsigned, forged, signed]).toEqual([401, 401, 204]);
          expect(jobs.filter((job) => job._tag === "Sync")).toEqual([
            { _tag: "Sync", accountId, historyId: "4242" },
          ]);
        }).pipe(Effect.scoped)
    );
  }
);

it.live(SignedPush.pipe(Layer.provideMerge(WorkerHarness)), 60_000)(
  "gmail webhook with a worker",
  (it) => {
    it.effect("an SSE client sees the hint after GmailFake delivers", () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const fetch = yield* makeFetch;
        const { accountId, session } = yield* connectWithSession("sse");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const before = yield* events(accountId);

        const stream = yield* openStream(
          "/v1/mail/events",
          session.jar.header()
        );
        const connected = yield* stream.next;
        const firstHint = Effect.gen(function* () {
          for (;;) {
            const frame = yield* stream.next;
            if (frame === "" || frame.includes("data: ")) {
              return frame;
            }
          }
        });
        const delivered = yield* fake.deliver({
          from: "push@example.com",
          subject: "Over SSE",
          text: "Body",
        });
        yield* push(
          fetch,
          { emailAddress: "owner@example.com", historyId: delivered.historyId },
          yield* signedHeader
        );
        const text = yield* firstHint.pipe(Effect.timeout("15 seconds"));
        const hint = JSON.parse(
          text.split("data: ")[1]?.split("\n")[0] ?? "{}"
        ) as { accountId: string; seq: number };

        expect(stream.status).toBe(200);
        expect(stream.contentType).toBe("text/event-stream");
        expect(connected.startsWith(": connected")).toBe(true);
        expect({
          accountId: hint.accountId,
          fresh: hint.seq > (before.at(-1)?.seq ?? 0),
        }).toEqual({ accountId, fresh: true });
      }).pipe(Effect.scoped)
    );
  }
);

it.live(WorkerHarness, 60_000)("sweep-stale", (it) => {
  it.effect("the sweep catches a delivery that got no push", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const jobs = yield* MailJobs;
      const { accountId } = yield* connectWithSession("sweep");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );
      const before = yield* events(accountId);

      yield* fake.deliver({
        from: "silent@example.com",
        subject: "No push",
        text: "Body",
      });
      yield* jobs.enqueue({ _tag: "SweepStale" });
      const after = yield* eventually(
        events(accountId),
        (rows) =>
          rows.filter((row) => row.type === "message.ready").length >
          before.filter((row) => row.type === "message.ready").length
      );

      expect(after.slice(before.length).map((row) => row.type)).toContain(
        "message.synced"
      );
    })
  );
});

it.live(WorkerHarness, 60_000)("renew-watches", (it) => {
  it.effect("renew-watches renews a watch that expires within a day", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const jobs = yield* MailJobs;
      const { accountId } = yield* connectWithSession("renew");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );
      yield* Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ watchExpiresAt: new Date(Date.now() + 3_600_000) })
          .where(eq(mailAccount.id, accountId))
      );

      yield* jobs.enqueue({ _tag: "RenewWatches" });
      const renewed = yield* eventually(
        accountState(accountId),
        (state) =>
          (state?.watchExpiresAt?.getTime() ?? 0) > Date.now() + 6 * 86_400_000
      );

      expect(renewed?.watchExpiresAt).toBeInstanceOf(Date);
    })
  );
});
