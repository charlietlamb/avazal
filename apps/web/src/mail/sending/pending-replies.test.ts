import { describe, expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { withPendingReplies } from "@/mail/sending/pending-replies";
import type { SendPhase, TrackedSend } from "@/mail/sending/send-phase";

const AT = (seconds: number) => new Date(seconds * 1000);

const message = (
  id: string,
  sentAt: Date,
  fromOwner: boolean
): ThreadMessage => ({
  id,
  from: fromOwner ? "Olive <olive@acme.test>" : "Maya <maya@fund.example>",
  fromEmail: fromOwner ? "olive@acme.test" : "maya@fund.example",
  to: "",
  cc: "",
  sentAt,
  text: id,
  html: null,
  fromOwner,
  deliveryFailures: [],
  attachments: [],
});

const reply = (
  phase: SendPhase,
  threadId = "thr_1",
  sendAt = AT(100)
): TrackedSend => ({
  acceptedAt: AT(95),
  origin: {
    kind: "reply",
    threadId,
    message: message("pending:mout_1", sendAt, true),
  },
  outboxId: OutboxId.make("mout_1"),
  phase,
  recipient: "Maya",
  sendAt,
  undoUntil: sendAt,
});

const ids = (shown: ReturnType<typeof withPendingReplies>) => ({
  messages: shown.messages.map(({ id }) => id),
  sending: [...shown.sendingIds],
});

const thread = [message("m1", AT(10), false)];

describe("withPendingReplies", () => {
  test("appends a reply in the outbox as a sending message", () => {
    expect(
      ids(withPendingReplies(thread, [reply({ _tag: "Undoable" })], "thr_1"))
    ).toEqual({
      messages: ["m1", "pending:mout_1"],
      sending: ["pending:mout_1"],
    });
  });

  test("keeps a sent reply until sync ingests the owner's message", () => {
    const sent = reply({ _tag: "Sent" });
    expect([
      ids(withPendingReplies(thread, [sent], "thr_1")),
      ids(
        withPendingReplies(
          [...thread, message("m2", AT(101), true)],
          [sent],
          "thr_1"
        )
      ),
    ]).toEqual([
      { messages: ["m1", "pending:mout_1"], sending: ["pending:mout_1"] },
      { messages: ["m1", "m2"], sending: [] },
    ]);
  });

  test("an older owner message does not count as the ingested reply", () => {
    expect(
      ids(
        withPendingReplies(
          [message("m0", AT(50), true), ...thread],
          [reply({ _tag: "Sending" })],
          "thr_1"
        )
      ).messages
    ).toEqual(["m0", "m1", "pending:mout_1"]);
  });

  test("drops undone, failed, and scheduled replies and other threads' replies", () => {
    expect(
      ids(
        withPendingReplies(
          thread,
          [
            reply({ _tag: "Undone" }),
            reply({ _tag: "Failed", reconnect: true }),
            reply({ _tag: "Scheduled" }),
            reply({ _tag: "Undoable" }, "thr_2"),
          ],
          "thr_1"
        )
      )
    ).toEqual({ messages: ["m1"], sending: [] });
  });
});
