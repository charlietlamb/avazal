import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import type { ApiCall } from "../api-client";
import { apiHarness } from "../api-client";
import { composeRow, outboxRow } from "./outbox-rows";
import {
  cancel,
  mailComposeDraft,
  sendCompose,
  signedIn,
} from "./send-api-calls";

const HOUR = 3_600_000;

const Harness = apiHarness({ enabled: true });

const hoursFromNow = (hours: number) =>
  new Date(Date.now() + hours * HOUR).toISOString();

const reschedule = (call: ApiCall, outboxId: string, sendAt: string) =>
  call(`/v1/mail/outbox/${outboxId}/reschedule`, {
    method: "POST",
    body: JSON.stringify({ sendAt }),
  });

const scheduledById = (call: ApiCall, outboxId: string) =>
  Effect.map(call("/v1/mail/outbox?status=scheduled"), ({ body }) =>
    body.find(({ id }: { id: string }) => id === outboxId)
  );

it.live(Harness, 60_000)("send later API", (it) => {
  it.effect(
    "compose send with sendAt answers 202 for that time, lists the body, and reschedule moves it",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const id = yield* mailComposeDraft(call, "Board deck");
        const sendAt = hoursFromNow(3);
        const accepted = yield* sendCompose(call, id, sendAt);
        const { outboxId } = accepted.body;
        const listed = yield* scheduledById(call, outboxId);
        const earlier = hoursFromNow(1);
        const moved = yield* reschedule(call, outboxId, earlier);
        const relisted = yield* scheduledById(call, outboxId);
        const movedRow = yield* outboxRow(outboxId);
        const edited = yield* cancel(call, outboxId);
        const reopened = yield* call(`/v1/mail/compose/${id}`);
        const afterCancel = yield* reschedule(call, outboxId, sendAt);

        expect(accepted.status).toBe(202);
        expect(accepted.body.sendAt).toBe(sendAt);
        expect(Date.parse(accepted.body.undoUntil)).toBeLessThan(
          Date.parse(sendAt)
        );
        expect(listed).toMatchObject({
          id: outboxId,
          source: "compose",
          sourceId: id,
          status: "scheduled",
          sendAt,
          subject: "Board deck",
          to: [{ email: "ada@example.com", name: "Ada Lovelace" }],
        });
        expect(listed.body).toStartWith("Board deck body.\n\n-- \n");
        expect(moved.status).toBe(200);
        expect(moved.body).toMatchObject({
          id: outboxId,
          status: "scheduled",
          sendAt: earlier,
        });
        expect(relisted.sendAt).toBe(earlier);
        expect({
          status: movedRow?.status,
          attempts: movedRow?.attempts,
          sendAt: movedRow?.sendAt.toISOString(),
        }).toEqual({ status: "scheduled", attempts: 0, sendAt: earlier });
        expect(edited).toEqual({
          status: 200,
          body: {
            source: "compose",
            draft: {
              id,
              accountId: edited.body.draft.accountId,
              attachments: [],
              from: null,
              to: ["Ada Lovelace <ada@example.com>"],
              cc: [],
              bcc: [],
              subject: "Board deck",
              body: "Board deck body.",
              updatedAt: edited.body.draft.updatedAt,
            },
          },
        });
        expect({ status: reopened.status, body: reopened.body.body }).toEqual({
          status: 200,
          body: "Board deck body.",
        });
        expect(yield* composeRow(id)).toMatchObject({ outboxId: null });
        expect(afterCancel).toEqual({
          status: 409,
          body: {
            _tag: "AlreadySent",
            message: "This email already left the outbox",
            status: "cancelled",
          },
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "reschedule after the send left answers 409 AlreadySent and leaves send_at alone",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const id = yield* mailComposeDraft(call, "Leaving soon");
        const sendAt = new Date(Date.now() + 1500).toISOString();
        const accepted = yield* sendCompose(call, id, sendAt);
        const { outboxId } = accepted.body;
        const sent = yield* eventually(
          outboxRow(outboxId),
          (row) => row?.status === "sent" && row.settledAt !== null
        );
        const late = yield* reschedule(call, outboxId, hoursFromNow(2));
        const after = yield* outboxRow(outboxId);

        expect(late).toEqual({
          status: 409,
          body: {
            _tag: "AlreadySent",
            message: "This email already left the outbox",
            status: "sent",
          },
        });
        expect({
          status: after?.status,
          attempts: after?.attempts,
          sendAt: after?.sendAt.toISOString(),
        }).toEqual({ status: "sent", attempts: 1, sendAt });
        expect(after).toEqual(sent);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a send time in the past or over a year out answers 422, and an unknown send 404",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        const id = yield* mailComposeDraft(call, "Wrong time");
        const past = yield* sendCompose(call, id, hoursFromNow(-1));
        const accepted = yield* sendCompose(call, id, hoursFromNow(2));
        const tooFar = yield* reschedule(
          call,
          accepted.body.outboxId,
          hoursFromNow(24 * 366)
        );
        const missing = yield* reschedule(
          call,
          "mout_nothinghere",
          hoursFromNow(1)
        );

        expect(past).toEqual({
          status: 422,
          body: {
            _tag: "InvalidSendTime",
            message: "Pick a time in the next year",
            reason: "past",
          },
        });
        expect(accepted.status).toBe(202);
        expect(tooFar).toEqual({
          status: 422,
          body: {
            _tag: "InvalidSendTime",
            message: "Pick a time in the next year",
            reason: "tooFar",
          },
        });
        expect(missing.status).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect("reply with sendAt schedules the reply for that time", () =>
    Effect.gen(function* () {
      const call = yield* signedIn;
      const inbox = yield* call("/v1/mail/threads?tab=needs_reply");
      const target = inbox.body.threads.find(
        ({ subject }: { subject: string }) =>
          subject === "Re: Pilot contract redlines"
      );
      const detail = yield* call(`/v1/mail/threads/${target.id}`);
      const sendAt = hoursFromNow(14);
      const accepted = yield* call(`/v1/mail/threads/${target.id}/reply`, {
        method: "POST",
        body: JSON.stringify({
          draftId: detail.body.draft.id,
          recipients: detail.body.draft.recipients,
          body: "Signing first thing tomorrow.",
          gapValues: {},
          sendAt,
        }),
      });
      const listed = yield* scheduledById(call, accepted.body.outboxId);
      const thread = yield* call(`/v1/mail/threads/${target.id}`);

      expect(accepted.status).toBe(202);
      expect(accepted.body.sendAt).toBe(sendAt);
      expect(listed).toMatchObject({
        source: "draft",
        sourceId: detail.body.draft.id,
        sendAt,
        subject: "Re: Pilot contract redlines",
      });
      expect(listed.body).toStartWith("Signing first thing tomorrow.");
      expect(thread.body.draft.sending).toEqual({
        outboxId: accepted.body.outboxId,
        status: "scheduled",
        sendAt,
      });
    }).pipe(Effect.scoped)
  );
});
