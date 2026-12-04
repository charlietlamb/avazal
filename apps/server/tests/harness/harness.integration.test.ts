import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import {
  PubSubSigner,
  PubSubSignerLive,
} from "@avazal/testing/aws/pubsub-signer";
import { TestQueue, TestQueueLive } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import {
  GetQueueAttributesCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
} from "@aws-sdk/client-sqs";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer, TestClock } from "effect";
import { createRemoteJWKSet, jwtVerify } from "jose";

const Harness = Layer.mergeAll(
  TestDatabase,
  TestQueueLive,
  GmailFakeLive,
  PubSubSignerLive
);

it.layer(Harness)("integration harness", (it) => {
  it.effect("migrates a fresh database", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { rows } = yield* Effect.promise(() =>
        db.execute(
          sql`SELECT current_database() LIKE 'test\\_%' AS fresh, (SELECT count(*)::int FROM "user") AS users`
        )
      );

      expect(rows).toEqual([{ fresh: true, users: 0 }]);
    })
  );

  it.effect(
    "round-trips a FIFO message on a queue with a five-receive redrive policy",
    () =>
      Effect.gen(function* () {
        const { client, queueUrl } = yield* TestQueue;
        yield* Effect.promise(() =>
          client.send(
            new SendMessageCommand({
              QueueUrl: queueUrl,
              MessageBody: '{"_tag":"Sync"}',
              MessageGroupId: "acct_1",
              MessageDeduplicationId: "acct_1:Sync:1",
            })
          )
        );
        const received = yield* Effect.promise(() =>
          client.send(
            new ReceiveMessageCommand({
              QueueUrl: queueUrl,
              WaitTimeSeconds: 1,
              MessageSystemAttributeNames: ["MessageGroupId"],
            })
          )
        );
        const attributes = yield* Effect.promise(() =>
          client.send(
            new GetQueueAttributesCommand({
              QueueUrl: queueUrl,
              AttributeNames: ["RedrivePolicy"],
            })
          )
        );

        expect(
          received.Messages?.map((message) => [
            message.Body,
            message.Attributes?.MessageGroupId,
          ])
        ).toEqual([['{"_tag":"Sync"}', "acct_1"]]);
        expect(
          JSON.parse(attributes.Attributes?.RedrivePolicy ?? "{}")
            .maxReceiveCount
        ).toBe(5);
      })
  );

  it.effect("serves a scripted Gmail mailbox", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const delivered = yield* fake.deliver({
        from: "ada@example.com",
        subject: "Hello",
        text: "Hi there",
      });

      expect([delivered.id, delivered.historyId]).toEqual(["1800000001", 1001]);
    })
  );

  it.effect("signs push tokens the JWKS verifies", () =>
    Effect.gen(function* () {
      const signer = yield* PubSubSigner;
      const token = yield* signer.sign({
        audience: "https://api.avazal.com/webhooks/gmail",
        email: "gmail-push-invoker@avazal-prod.iam.gserviceaccount.com",
      });
      const { payload } = yield* Effect.promise(() =>
        jwtVerify(token, createRemoteJWKSet(new URL(signer.jwksUrl)), {
          audience: "https://api.avazal.com/webhooks/gmail",
          issuer: "https://accounts.google.com",
          currentDate: new Date(0),
        })
      );

      expect(payload.email).toBe(
        "gmail-push-invoker@avazal-prod.iam.gserviceaccount.com"
      );
    })
  );

  it.effect("advances time with TestClock", () =>
    Effect.gen(function* () {
      yield* TestClock.adjust("5 minutes");

      expect(yield* Clock.currentTimeMillis).toBe(300_000);
    })
  );
});
