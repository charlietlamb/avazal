import { describe, expect, test } from "bun:test";
import { DraftId, type ThreadMessage } from "@avazal/schema/mail/ai";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { MailMessageWireId } from "@avazal/schema/mail/wire-ids";
import { withPendingReplies } from "@/mail/sending/pending-replies";
import type { SendPhase, TrackedSend } from "@/mail/sending/send-phase";

const AT = (seconds: number) => new Date(seconds * 1000);

const message = (
  id: string,
  sentAt: Date,
  fromOwner: boolean
): ThreadMessage => ({
  id: MailMessageWireId.make(id),
  from: fromOwner ? "Olive <olive@acme.test>" : "Maya <maya@fund.example>",
  fromEmail: fromOwner ? "olive@acme.test" : "maya@fund.example",
  to: "",
  cc: "",
  sentAt,
  text: id,
  html: null,
  fromOwner,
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
    reply: {
      draftId: DraftId.make("mdrf_1"),
      body: "Hi",
      gapValues: {},
      recipients: { to: [], cc: [] },
    },
  },
  outboxId: OutboxId.make("mout_1"),
  phase,
  recipient: "Maya",
  sendAt,
  undoUntil: sendAt,
});

const ids = (shown: ReturnType<typeof withPendingReplies>) => ({
  messages: shown.messages.map(({ id }) => id),
  outgoing: [...shown.outgoing.keys()],
});

const thread = [message("m1", AT(10), false)];

describe("withPendingReplies", () => {
  test("appends a reply in the outbox as a sending message", () => {
    expect(
      ids(withPendingReplies(thread, [reply({ _tag: "Undoable" })], "thr_1"))
    ).toEqual({
      messages: [
        MailMessageWireId.make("m1"),
        MailMessageWireId.make("pending:mout_1"),
      ],
      outgoing: ["pending:mout_1"],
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
      {
        messages: [
          MailMessageWireId.make("m1"),
          MailMessageWireId.make("pending:mout_1"),
        ],
        outgoing: ["pending:mout_1"],
      },
      {
        messages: [MailMessageWireId.make("m1"), MailMessageWireId.make("m2")],
        outgoing: [],
      },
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
    ).toEqual([
      MailMessageWireId.make("m0"),
      MailMessageWireId.make("m1"),
      MailMessageWireId.make("pending:mout_1"),
    ]);
  });

  test("drops undone replies and other threads' replies", () => {
    expect(
      ids(
        withPendingReplies(
          thread,
          [reply({ _tag: "Undone" }), reply({ _tag: "Undoable" }, "thr_2")],
          "thr_1"
        )
      )
    ).toEqual({ messages: [MailMessageWireId.make("m1")], outgoing: [] });
  });

  test("keeps scheduled and failed replies in the stream", () => {
    const phases: SendPhase[] = [
      { _tag: "Scheduled" },
      { _tag: "Failed", reason: null, reconnect: false },
    ];
    for (const phase of phases) {
      expect(
        ids(withPendingReplies(thread, [reply(phase)], "thr_1")).outgoing
      ).toEqual(["pending:mout_1"]);
    }
  });
});
