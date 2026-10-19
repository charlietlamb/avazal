import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect } from "effect";
import { makeFetch } from "../src/app";
import { apiClient, apiHarness } from "./api-client";
import { eventually, TEST_OUTBOX_CONFIG } from "./worker-harness";

const API = "http://127.0.0.1:3003";
const WEB = "http://localhost:3005";
const UNDO_SECONDS = 2;

const Harness = apiHarness(
  { enabled: true },
  { ...TEST_OUTBOX_CONFIG, undo: Duration.seconds(UNDO_SECONDS) }
);

const signedIn = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  const cookie = yield* Effect.promise(async () => {
    const response = await fetch(
      new Request(`${API}/api/dev/sign-in`, {
        method: "POST",
        headers: { origin: WEB },
      })
    );
    return (response.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
  });
  return yield* apiClient({ jar: { header: () => cookie } });
});

type Call = Effect.Effect.Success<typeof signedIn>;

const composeDraft = (call: Call, subject: string) =>
  Effect.map(
    call("/v1/mail/compose", {
      method: "POST",
      body: JSON.stringify({
        to: ["Ada Lovelace <ada@example.com>"],
        cc: [],
        bcc: [],
        subject,
        body: `${subject} body.`,
      }),
    }),
    (response) => response.body.id as string
  );

const sendCompose = (call: Call, id: string) =>
  call(`/v1/mail/compose/${id}/send`, { method: "POST" });

const cancel = (call: Call, outboxId: string) =>
  call(`/v1/mail/outbox/${outboxId}/cancel`, { method: "POST" });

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
        const id = yield* composeDraft(call, "Launch plan");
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
            error: null,
          },
        ]);
        expect(restored.status).toBe(200);
        expect(restored.body).toMatchObject({
          source: "compose",
          draft: {
            id,
            to: ["Ada Lovelace <ada@example.com>"],
            subject: "Launch plan",
            body: "Launch plan body.",
          },
        });
        expect(again.status).toBe(200);
        expect(afterCancel.body).toEqual([]);
        expect(draft.status).toBe(200);
        expect(draft.body.body).toBe("Launch plan body.");
      }).pipe(Effect.scoped)
  );

  it.effect("cancel after the send left the outbox answers 409", () =>
    Effect.gen(function* () {
      const call = yield* signedIn;
      const id = yield* composeDraft(call, "Too late");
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

  it.effect(
    "sending from a mailbox that needs reconnecting answers 409 ReconnectRequired",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const id = yield* composeDraft(call, "Blocked");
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
