import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Schema, TestClock, TestContext } from "effect";
import { apiClient, apiWithoutWorker } from "../api-client";
import {
  connectWithSession,
  TEST_OUTBOX_CONFIG,
} from "../worker/worker-harness";
import {
  accountStatus,
  composeRow,
  gmailCalls,
  outboxRow,
  outboxRowCount,
  rawBody,
  rawHeaders,
  sentWithMessageId,
  wakingSleeps,
} from "./outbox-rows";

const DELIVERED_AT = new Date("2099-01-05T09:30:00.000Z");
const UNDO = Duration.seconds(5);

const Harness = apiWithoutWorker({ ...TEST_OUTBOX_CONFIG, undo: UNDO });

const MESSAGE_ID = /^<mmid_[0-9a-z]+@example\.com>$/;
const OUTBOX_ID = /^mout_[0-9a-z]+$/;
const decodeOutboxId = Schema.decodeUnknownSync(OutboxId);

const onceConnected = (slug: string) => {
  let connected:
    | Effect.Effect.Success<ReturnType<typeof connectWithSession>>
    | undefined;
  return Effect.gen(function* () {
    connected ??= yield* connectWithSession(slug);
    return connected;
  });
};

const deliverAt = (at: Date, outboxId: string) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(at.getTime());
    yield* (yield* Outbox).deliver(decodeOutboxId(outboxId));
  }).pipe(Effect.provide(TestContext.TestContext));

const signedInSender = (slug: string) => {
  const connected = onceConnected(slug);
  return Effect.gen(function* () {
    const { accountId, session } = yield* connected;
    const call = yield* apiClient(session);
    const compose = (fields: Record<string, unknown>) =>
      Effect.map(
        call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({ cc: [], bcc: [], ...fields }),
        }),
        (response) => response.body.id as string
      );
    const send = (id: string) =>
      call(`/v1/mail/compose/${id}/send`, { method: "POST", body: "{}" });
    const cancel = (outboxId: string) =>
      call(`/v1/mail/outbox/${outboxId}/cancel`, { method: "POST" });
    return { accountId, call, compose, send, cancel };
  });
};

const sender = signedInSender("http-send");
const revokedSender = signedInSender("http-send-revoked");

const callsSince = (before: number) =>
  Effect.map(gmailCalls, (calls) => calls.slice(before));

it.live(Harness, 90_000)("HTTP send against gmail-fake", (it) => {
  it.effect(
    "answers 202 with the undo window, then delivers one message with exact headers and settles the row",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const { call, compose, send } = yield* sender;
        yield* fake.setSignature("<div>Olive Owner</div><div>Acme</div>");
        const id = yield* compose({
          to: ["Ada Lovelace <ada@example.com>"],
          cc: ["Grace Hopper <grace@example.com>"],
          bcc: ["audit@example.com"],
          subject: "Café plans for Q4",
          body: "See you at the café on Friday.",
        });
        const callsBefore = (yield* gmailCalls).length;

        const accepted = yield* send(id);
        const queued = yield* outboxRow(accepted.body.outboxId);
        const draftWhileQueued = yield* composeRow(id);
        yield* deliverAt(DELIVERED_AT, accepted.body.outboxId);
        const settled = yield* outboxRow(accepted.body.outboxId);
        const delivered = yield* sentWithMessageId(queued?.messageId ?? "");
        const afterSend = yield* call(`/v1/mail/compose/${id}`);

        expect(accepted.body.outboxId).toMatch(OUTBOX_ID);
        expect(queued?.messageId).toMatch(MESSAGE_ID);
        expect(accepted).toEqual({
          status: 202,
          body: {
            outboxId: accepted.body.outboxId,
            sendAt: queued?.sendAt.toISOString(),
            undoUntil: queued?.sendAt.toISOString(),
          },
        });
        expect(
          (queued?.sendAt.getTime() ?? 0) - (queued?.createdAt.getTime() ?? 0)
        ).toBe(5000);
        expect({
          status: queued?.status,
          attempts: queued?.attempts,
          lastError: queued?.lastError,
          claimedAt: queued?.claimedAt,
          settledAt: queued?.settledAt,
          providerMessageId: queued?.providerMessageId,
        }).toEqual({
          status: "scheduled",
          attempts: 0,
          lastError: null,
          claimedAt: null,
          settledAt: null,
          providerMessageId: null,
        });
        expect(draftWhileQueued?.outboxId).toBe(accepted.body.outboxId);
        expect(delivered.length).toBe(1);
        const [message] = delivered;
        expect({
          status: settled?.status,
          attempts: settled?.attempts,
          lastError: settled?.lastError,
          claimedAt: settled?.claimedAt,
          settledAt: settled?.settledAt,
          providerMessageId: settled?.providerMessageId,
          providerThreadId: settled?.providerThreadId,
        }).toEqual({
          status: "sent",
          attempts: 1,
          lastError: null,
          claimedAt: null,
          settledAt: DELIVERED_AT,
          providerMessageId: message?.id,
          providerThreadId: message?.threadId,
        });
        expect(rawHeaders(message?.raw ?? "")).toEqual([
          "From: Owner <owner@example.com>",
          "To: Ada Lovelace <ada@example.com>",
          "Cc: Grace Hopper <grace@example.com>",
          "Bcc: audit@example.com",
          "Subject: =?UTF-8?B?Q2Fmw6kgcGxhbnMgZm9yIFE0?=",
          "Date: Mon, 05 Jan 2099 09:30:00 +0000",
          `Message-ID: ${queued?.messageId}`,
          "MIME-Version: 1.0",
          "Content-Type: text/plain; charset=UTF-8",
          "Content-Transfer-Encoding: quoted-printable",
        ]);
        expect(rawBody(message?.raw ?? "")).toBe(
          [
            "See you at the caf=C3=A9 on Friday.",
            "",
            "--=20",
            "Olive Owner",
            "Acme",
          ].join("\r\n")
        );
        expect(yield* callsSince(callsBefore)).toEqual(["POST /messages/send"]);
        expect(yield* composeRow(id)).toBeUndefined();
        expect(afterSend.status).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "undo inside the window answers 200 with the restored draft, cancels the row, and nothing reaches Gmail",
    () =>
      Effect.gen(function* () {
        const { compose, send, cancel } = yield* sender;
        const id = yield* compose({
          to: ["Ada Lovelace <ada@example.com>"],
          subject: "Undo me",
          body: "Not yet.",
        });
        const callsBefore = (yield* gmailCalls).length;

        const accepted = yield* send(id);
        const restored = yield* cancel(accepted.body.outboxId);
        yield* deliverAt(DELIVERED_AT, accepted.body.outboxId);
        const row = yield* outboxRow(accepted.body.outboxId);

        expect(restored).toEqual({
          status: 200,
          body: {
            source: "compose",
            draft: {
              id,
              accountId: restored.body.draft.accountId,
              attachments: [],
              from: null,
              to: ["Ada Lovelace <ada@example.com>"],
              cc: [],
              bcc: [],
              subject: "Undo me",
              body: "Not yet.",
              updatedAt: restored.body.draft.updatedAt,
            },
          },
        });
        expect({
          status: row?.status,
          attempts: row?.attempts,
          lastError: row?.lastError,
          claimedAt: row?.claimedAt,
          providerMessageId: row?.providerMessageId,
          settledInsideWindow:
            (row?.settledAt?.getTime() ?? Number.POSITIVE_INFINITY) <
            (row?.sendAt.getTime() ?? 0),
        }).toEqual({
          status: "cancelled",
          attempts: 0,
          lastError: null,
          claimedAt: null,
          providerMessageId: null,
          settledInsideWindow: true,
        });
        expect(yield* composeRow(id)).toEqual({
          to: ["Ada Lovelace <ada@example.com>"],
          cc: [],
          bcc: [],
          subject: "Undo me",
          body: "Not yet.",
          fromAddress: null,
          outboxId: null,
        });
        expect(yield* sentWithMessageId(row?.messageId ?? "")).toEqual([]);
        expect(yield* callsSince(callsBefore)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "undo after the send left answers 409 AlreadySent and leaves the row sent",
    () =>
      Effect.gen(function* () {
        const { compose, send, cancel } = yield* sender;
        const id = yield* compose({
          to: ["Ada Lovelace <ada@example.com>"],
          subject: "Too late",
          body: "Gone.",
        });

        const accepted = yield* send(id);
        yield* deliverAt(DELIVERED_AT, accepted.body.outboxId);
        const late = yield* cancel(accepted.body.outboxId);
        const row = yield* outboxRow(accepted.body.outboxId);

        expect(late).toEqual({
          status: 409,
          body: {
            _tag: "AlreadySent",
            message: "This email already left the outbox",
            status: "sent",
          },
        });
        expect({ status: row?.status, attempts: row?.attempts }).toEqual({
          status: "sent",
          attempts: 1,
        });
        expect(
          (yield* sentWithMessageId(row?.messageId ?? "")).map(
            ({ subject }) => subject
          )
        ).toEqual(["Too late"]);
      }).pipe(Effect.scoped)
  );
});

const statusAt = (outboxId: string) =>
  Effect.map(outboxRow(outboxId), (row) => ({
    status: row?.status,
    attempts: row?.attempts,
    lastError: row?.lastError,
  }));

it.live(Harness, 90_000)("HTTP send with a revoked Gmail token", (it) => {
  it.effect(
    "retries until the refresh streak proves the grant revoked, fails ReconnectRequired, never resends, and refuses the next send with 409 before writing a row",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const outbox = yield* Outbox;
        const { accountId, compose, send } = yield* revokedSender;
        const first = yield* compose({
          to: ["Ada Lovelace <ada@example.com>"],
          subject: "Revoked",
          body: "Will not go.",
        });
        const accepted = yield* send(first);
        const { outboxId } = accepted.body;
        yield* fake.revokeToken();
        const callsBefore = (yield* gmailCalls).length;

        const attempts = yield* Effect.gen(function* () {
          const seen: Effect.Effect.Success<ReturnType<typeof statusAt>>[] = [];
          for (const minutes of [0, 5, 15]) {
            yield* TestClock.setTime(DELIVERED_AT.getTime() + minutes * 60_000);
            yield* wakingSleeps(outbox.deliver(decodeOutboxId(outboxId)));
            seen.push(yield* statusAt(outboxId));
          }
          yield* TestClock.adjust("1 hour");
          yield* outbox.sweep();
          yield* wakingSleeps(outbox.deliver(decodeOutboxId(outboxId)));
          return seen;
        }).pipe(Effect.provide(TestContext.TestContext));
        const failed = yield* outboxRow(outboxId);
        const rowsBefore = yield* outboxRowCount(accountId);
        const second = yield* compose({
          to: ["Ada Lovelace <ada@example.com>"],
          subject: "Blocked",
          body: "Refused.",
        });
        const refused = yield* send(second);

        expect(attempts).toEqual([
          { status: "scheduled", attempts: 1, lastError: null },
          { status: "scheduled", attempts: 2, lastError: null },
          {
            status: "failed",
            attempts: 3,
            lastError: { _tag: "ReconnectRequired" },
          },
        ]);
        expect({
          status: failed?.status,
          attempts: failed?.attempts,
          settledAt: failed?.settledAt,
          providerMessageId: failed?.providerMessageId,
        }).toEqual({
          status: "failed",
          attempts: 3,
          settledAt: new Date(DELIVERED_AT.getTime() + 15 * 60_000),
          providerMessageId: null,
        });
        expect(yield* accountStatus(accountId)).toBe("ReauthRequired");
        expect(yield* callsSince(callsBefore)).toEqual(["POST /messages/send"]);
        expect(yield* sentWithMessageId(failed?.messageId ?? "")).toEqual([]);
        expect(refused).toEqual({
          status: 409,
          body: {
            _tag: "ReconnectRequired",
            message: "Gmail needs reconnecting",
          },
        });
        expect(yield* outboxRowCount(accountId)).toBe(rowsBefore);
        expect((yield* composeRow(second))?.outboxId).toBe(null);
      }).pipe(Effect.scoped)
  );
});
