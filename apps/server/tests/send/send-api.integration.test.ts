import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Duration, Effect } from "effect";
import { apiHarness } from "../api-client";
import { messagesOf } from "../security/sealed-mail";
import { TEST_OUTBOX_CONFIG } from "../worker/worker-harness";
import { outboxRow } from "./outbox-rows";
import {
  cancel,
  mailComposeDraft,
  sendCompose,
  signedIn,
} from "./send-api-calls";

const UNDO_SECONDS = 2;

const Harness = apiHarness(
  { enabled: true },
  { ...TEST_OUTBOX_CONFIG, undo: Duration.seconds(UNDO_SECONDS) }
);

const setAccountStatus = (status: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.update(mailAccount).set({ status, statusReason: null })
    )
  );

it.live(Harness, 60_000)("send API", (it) => {
  it.effect(
    "compose send answers 202 with the undo window, lists the send, and cancel restores the draft",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const id = yield* mailComposeDraft(call, "Launch plan");
        const before = Date.now();
        const accepted = yield* sendCompose(call, id);
        const scheduled = yield* call("/v1/mail/outbox?status=scheduled");
        const restored = yield* cancel(call, accepted.body.outboxId);
        const again = yield* cancel(call, accepted.body.outboxId);
        const afterCancel = yield* call("/v1/mail/outbox?status=scheduled");
        const draft = yield* call(`/v1/mail/compose/${id}`);
        const windowMillis = Date.parse(accepted.body.undoUntil) - before;

        expect(accepted.status).toBe(202);
        expect(Object.keys(accepted.body).sort()).toEqual([
          "outboxId",
          "sendAt",
          "undoUntil",
        ]);
        expect(accepted.body.outboxId).toStartWith("mout_");
        expect(accepted.body.undoUntil).toBe(accepted.body.sendAt);
        expect(windowMillis).toBeGreaterThanOrEqual(UNDO_SECONDS * 1000);
        expect(windowMillis).toBeLessThan(UNDO_SECONDS * 1000 + 1500);
        expect(scheduled.status).toBe(200);
        expect(
          scheduled.body.map(
            ({ accountId, ...send }: Record<string, unknown>) => ({
              ...send,
              accountId: typeof accountId,
            })
          )
        ).toEqual([
          {
            id: accepted.body.outboxId,
            accountId: "string",
            source: "compose",
            sourceId: id,
            status: "scheduled",
            sendAt: accepted.body.sendAt,
            subject: "Launch plan",
            to: [{ email: "ada@example.com", name: "Ada Lovelace" }],
            body: "Launch plan body.\n\n-- \nCharlie Lamb\nAvazal Test",
            attachments: [],
            error: null,
          },
        ]);
        expect(restored.status).toBe(200);
        expect(restored.body).toEqual({
          source: "compose",
          draft: {
            id,
            accountId: restored.body.draft.accountId,
            attachments: [],
            from: null,
            to: ["Ada Lovelace <ada@example.com>"],
            cc: [],
            bcc: [],
            subject: "Launch plan",
            body: "Launch plan body.",
            updatedAt: restored.body.draft.updatedAt,
          },
        });
        expect(restored.body.draft.accountId).toStartWith("macc_");
        expect(again.status).toBe(200);
        expect(afterCancel.body).toEqual([]);
        expect(draft.status).toBe(200);
        expect(draft.body.body).toBe("Launch plan body.");
      }).pipe(Effect.scoped)
  );

  it.effect("cancel after the send left the outbox answers 409", () =>
    Effect.gen(function* () {
      const call = yield* signedIn;
      const id = yield* mailComposeDraft(call, "Too late");
      const accepted = yield* sendCompose(call, id);
      yield* eventually(
        call(`/v1/mail/compose/${id}`),
        ({ status }) => status === 404
      );
      const late = yield* cancel(call, accepted.body.outboxId);
      const missing = yield* cancel(call, "mout_nothinghere");

      expect(late).toEqual({
        status: 409,
        body: {
          _tag: "AlreadySent",
          message: "This email already left the outbox",
          status: "sent",
        },
      });
      expect(missing.status).toBe(404);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "reply answers 202 and cancel restores the typed reply to an editable draft",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const inbox = yield* call("/v1/mail/threads?tab=needs_reply");
        const target = inbox.body.threads.find(
          ({ subject }: { subject: string }) =>
            subject === "Re: Pilot contract redlines"
        );
        const detail = yield* call(`/v1/mail/threads/${target.id}`);
        const draftId = detail.body.draft.id;
        const accepted = yield* call(`/v1/mail/threads/${target.id}/reply`, {
          method: "POST",
          body: JSON.stringify({
            draftId,
            recipients: detail.body.draft.recipients,
            body: "Redlines look right. Signing today.",
            gapValues: {},
          }),
        });
        const sending = yield* call(`/v1/mail/threads/${target.id}`);
        const restored = yield* cancel(call, accepted.body.outboxId);
        const reopened = yield* call(`/v1/mail/threads/${target.id}`);

        expect(accepted.status).toBe(202);
        expect(accepted.body.undoUntil).toBe(accepted.body.sendAt);
        expect(sending.body.draft.sending).toEqual({
          outboxId: accepted.body.outboxId,
          status: "scheduled",
          sendAt: accepted.body.sendAt,
        });
        expect(restored.status).toBe(200);
        expect(restored.body).toMatchObject({
          source: "draft",
          threadId: target.id,
          draft: {
            id: draftId,
            editedBody: "Redlines look right. Signing today.",
            status: { _tag: "Ready" },
          },
        });
        expect(restored.body.draft.sending).toBeUndefined();
        expect(reopened.body.draft.editedBody).toBe(
          "Redlines look right. Signing today."
        );
        expect(reopened.body.draft.sending).toBeUndefined();
      }).pipe(Effect.scoped)
  );

  it.effect("the sandbox records a sent message without its Bcc anywhere", () =>
    Effect.gen(function* () {
      const call = yield* signedIn;
      const created = yield* call("/v1/mail/compose", {
        method: "POST",
        body: JSON.stringify({
          to: ["Ada Lovelace <ada@example.com>"],
          cc: ["grace@example.com"],
          bcc: ["Audit Trail <audit@example.com>"],
          subject: "Quiet copy",
          body: "Only Ada and Grace see this.",
        }),
      });
      const accepted = yield* sendCompose(call, created.body.id);
      yield* eventually(
        call(`/v1/mail/compose/${created.body.id}`),
        ({ status }) => status === 404
      );
      const row = yield* outboxRow(accepted.body.outboxId);
      const stored = (yield* messagesOf(row?.accountId ?? "")).find(
        (message) => message.subject === "Quiet copy"
      );

      expect({
        from: stored?.fromAddress,
        to: stored?.toAddress,
        cc: stored?.ccAddress,
        headers: stored?.headers,
        labels: stored?.providerLabels,
      }).toEqual({
        from: "Charlie Lamb <charlie@avazal.test>",
        to: "Ada Lovelace <ada@example.com>",
        cc: "grace@example.com",
        headers: {
          "content-type": "text/plain; charset=UTF-8",
          "message-id": row?.messageId ?? "",
        },
        labels: ["SENT"],
      });
      expect(JSON.stringify(stored).includes("audit@example.com")).toBe(false);
      expect(row?.status).toBe("sent");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "sending from a mailbox that needs reconnecting answers 409 ReconnectRequired",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const id = yield* mailComposeDraft(call, "Blocked");
        yield* setAccountStatus("ReauthRequired");
        const refused = yield* sendCompose(call, id);
        const scheduled = yield* call("/v1/mail/outbox?status=scheduled");
        yield* setAccountStatus("Live");

        expect(refused).toEqual({
          status: 409,
          body: {
            _tag: "ReconnectRequired",
            message: "Gmail needs reconnecting",
          },
        });
        expect(scheduled.body).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
