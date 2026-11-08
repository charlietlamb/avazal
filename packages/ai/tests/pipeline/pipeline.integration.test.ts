import { expect } from "bun:test";
import { ContactProjection } from "@avazal/contacts/services/contact-projection";
import { Database } from "@avazal/db/client";
import { mailAccount, mailMessage } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { ReadyMessages } from "@avazal/mail/ports/ready-messages";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { MailSync } from "@avazal/mail/services/sync/sync-mailbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq, sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { ReadyMessagesLive } from "../../src/services/outbox/ready-messages-live";
import { classificationOf } from "../mail-seed";
import {
  connectAccount,
  jev,
  model,
  pipelineHarness,
  runWorkers,
} from "./pipeline-harness";

const PIPELINE_TIMEOUT_MS = 20_000;

const listedEvents = (viewer: Session, accountId: MailAccountId) =>
  Effect.flatMap(MailStore, (store) =>
    Effect.map(store.eventsAfter(viewer, accountId, 0, 100), (events) =>
      (events ?? []).map((event) => ({
        type: event.type,
        messageId: (event.payload as { messageId?: string }).messageId,
      }))
    )
  );

const firstMessageId = (rows: readonly { messageId?: string | undefined }[]) =>
  rows.find((row) => row.messageId !== undefined)?.messageId ?? "";

const deliverAndSync = (accountId: MailAccountId, subject: string) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    yield* fake.deliver({
      from: "Maya <maya@fund.example>",
      subject,
      text: "Can you sign the term sheet by Friday?",
    });
    yield* (yield* MailSync).sync(accountId, "push");
  });

it.live(pipelineHarness(ReadyMessagesLive), 60_000)(
  "classification pipeline",
  (it) => {
    it.effect(
      "deliver, sync, hydrate, and Classify end with message.classified in the events list",
      () =>
        Effect.gen(function* () {
          jev.reset();
          yield* runWorkers;
          const { accountId, organizationId, userId } =
            yield* connectAccount("flow");

          yield* deliverAndSync(accountId, "Term sheet");
          const events = yield* eventually(
            listedEvents({ organizationId, userId }, accountId),
            (rows) => rows.some((row) => row.type === "message.classified"),
            PIPELINE_TIMEOUT_MS
          );
          const messageId = firstMessageId(events);

          expect(events).toEqual([
            { type: "mailbox.status_changed", messageId: undefined },
            { type: "mailbox.status_changed", messageId: undefined },
            { type: "message.synced", messageId },
            { type: "message.ready", messageId },
            { type: "message.classified", messageId },
          ]);
          expect(yield* classificationOf(messageId)).toEqual([
            {
              tab: "needs_reply",
              source: "jev",
              fromPerson: 0.875,
              needsReply: 0.75,
              model: "jev-memory",
            },
          ]);
          expect(jev.calls().length).toBe(1);
        }).pipe(Effect.scoped)
    );

    it.effect(
      "a known sender's question goes on from message.classified to draft.ready",
      () =>
        Effect.gen(function* () {
          jev.reset();
          model.reset();
          const db = yield* Database;
          const fake = yield* GmailFake;
          yield* runWorkers;
          const { accountId, organizationId, userId } =
            yield* connectAccount("drafted");
          const [owner] = yield* Effect.promise(() =>
            db
              .select({ userId: mailAccount.userId })
              .from(mailAccount)
              .where(eq(mailAccount.id, accountId))
          );
          yield* (yield* DraftStore).writeSettings(
            { userId: owner?.userId ?? "", organizationId },
            { draftsEnabled: true, instructions: "" },
            new Date(0)
          );
          yield* fake.deliver({
            from: fake.emailAddress,
            to: "Maya <maya@fund.example>",
            subject: "Intro",
            text: "Happy to help.",
            labelIds: ["SENT"],
            internalDate: Date.now() - 3_600_000,
          });
          yield* (yield* MailSync).sync(accountId, "push");
          yield* (yield* ContactProjection).backfill(accountId);

          yield* deliverAndSync(accountId, "Term sheet");
          const events = yield* eventually(
            listedEvents({ organizationId, userId }, accountId),
            (rows) => rows.some((row) => row.type === "draft.ready"),
            PIPELINE_TIMEOUT_MS
          );
          const inbound = events.find(
            (row) => row.type === "message.classified"
          )?.messageId;

          expect(
            events
              .filter(
                (row) =>
                  row.type === "draft.ready" ||
                  (inbound !== undefined && row.messageId === inbound)
              )
              .map((row) => row.type)
          ).toEqual([
            "message.synced",
            "message.ready",
            "message.classified",
            "draft.ready",
          ]);
          expect(model.prompts().length).toBe(1);
        }).pipe(Effect.scoped)
    );
  }
);

const CrashingNotify = Layer.effect(
  ReadyMessages,
  Effect.map(ReadyMessages, (live) =>
    ReadyMessages.of({
      notify: () =>
        Effect.fail(new Transient({ reason: "crashed before enqueue" })),
      sweep: live.sweep,
      backfillCompleted: live.backfillCompleted,
    })
  )
).pipe(Layer.provide(ReadyMessagesLive));

it.live(pipelineHarness(CrashingNotify), 60_000)(
  "classification pipeline after a crash before enqueue",
  (it) => {
    it.effect("the sweep finds the ready message and classifies it", () =>
      Effect.gen(function* () {
        jev.reset();
        const db = yield* Database;
        const ready = yield* ReadyMessages;
        yield* runWorkers;
        const { accountId, organizationId, userId } =
          yield* connectAccount("crash");

        yield* deliverAndSync(accountId, "Term sheet");
        const afterHydrate = yield* eventually(
          listedEvents({ organizationId, userId }, accountId),
          (rows) => rows.some((row) => row.type === "message.ready"),
          PIPELINE_TIMEOUT_MS
        );
        yield* Effect.sleep("1500 millis");
        const messageId = firstMessageId(afterHydrate);
        const beforeGrace = yield* ready.sweep();
        const unclassified = yield* classificationOf(messageId);
        yield* Effect.promise(() =>
          db
            .update(mailMessage)
            .set({
              syncedAt: sql`${mailMessage.syncedAt} - interval '3 minutes'`,
            })
            .where(eq(mailMessage.id, messageId))
        );
        yield* (yield* MailSync).sweepStale();
        const events = yield* eventually(
          listedEvents({ organizationId, userId }, accountId),
          (rows) => rows.some((row) => row.type === "message.classified"),
          PIPELINE_TIMEOUT_MS
        );

        expect(beforeGrace).toBe(0);
        expect(unclassified).toEqual([]);
        expect(events.map((row) => row.type)).toEqual([
          "mailbox.status_changed",
          "mailbox.status_changed",
          "message.synced",
          "message.ready",
          "message.classified",
        ]);
        expect((yield* classificationOf(messageId))[0]?.tab).toBe(
          "needs_reply"
        );
      }).pipe(Effect.scoped)
    );
  }
);
