import { describe, expect, test } from "bun:test";
import { ComposeDraftId } from "@avazal/schema/mail-ai";
import { OutboxId, type OutboxUpdate } from "@avazal/schema/outbox";
import {
  firstPhase,
  latestUndoable,
  nextPhase,
  recipientLabel,
  type SendPhase,
  type TrackedSend,
} from "@/mail/send-phase";
import { retryTitle, sendToastView } from "@/mail/send-toast-view";

const OUTBOX = OutboxId.make("mout_1");
const AT = (seconds: number) => new Date(seconds * 1000);

const update = (fields: Partial<OutboxUpdate>) => ({
  _tag: "Updated" as const,
  update: {
    outboxId: OUTBOX,
    status: "scheduled" as const,
    sendAt: AT(5),
    attempts: 0,
    ...fields,
  },
});

const replay = (events: Parameters<typeof nextPhase>[1][]) =>
  events.reduce<SendPhase>(nextPhase, { _tag: "Undoable" });

const send = (
  phase: SendPhase,
  origin: TrackedSend["origin"] = {
    kind: "compose",
    composeId: ComposeDraftId.make("mcmp_1"),
  }
): TrackedSend => ({
  acceptedAt: AT(0),
  origin,
  outboxId: OUTBOX,
  phase,
  recipient: "Ada Lovelace",
  sendAt: AT(5),
  undoUntil: AT(5),
});

describe("nextPhase", () => {
  test("the enqueue event keeps the undo window open until it closes", () => {
    expect([
      replay([update({})]),
      replay([update({}), { _tag: "WindowClosed" }]),
    ]).toEqual([{ _tag: "Undoable" }, { _tag: "Sending" }]);
  });

  test("a release back to scheduled after an attempt is a retry", () => {
    expect(
      replay([
        { _tag: "WindowClosed" },
        update({ status: "sending", attempts: 1 }),
        update({ status: "scheduled", attempts: 1, sendAt: AT(9) }),
      ])
    ).toEqual({ _tag: "Retrying", retryAt: AT(9) });
  });

  test("failures say whether Gmail needs reconnecting", () => {
    expect([
      replay([
        update({ status: "failed", error: { _tag: "ReconnectRequired" } }),
      ]),
      replay([
        update({
          status: "failed",
          error: { _tag: "RetriesExhausted", reason: "rate limited" },
        }),
      ]),
    ]).toEqual([
      { _tag: "Failed", reconnect: true },
      { _tag: "Failed", reconnect: false },
    ]);
  });

  test("a send due after its undo window starts scheduled and skips the undo window", () => {
    const scheduled = firstPhase({ sendAt: AT(3600), undoUntil: AT(5) });
    expect([
      firstPhase({ sendAt: AT(5), undoUntil: AT(5) }),
      scheduled,
      nextPhase(scheduled, { _tag: "WindowClosed" }),
      nextPhase(scheduled, update({ sendAt: AT(7200) })),
      nextPhase(scheduled, update({ status: "sending", attempts: 1 })),
      nextPhase(scheduled, { _tag: "SentNow" }),
      nextPhase({ _tag: "Undoable" }, { _tag: "SentNow" }),
    ]).toEqual([
      { _tag: "Undoable" },
      { _tag: "Scheduled" },
      { _tag: "Scheduled" },
      { _tag: "Scheduled" },
      { _tag: "Sending" },
      { _tag: "Sending" },
      { _tag: "Undoable" },
    ]);
  });

  test("a settled send ignores late events", () => {
    expect([
      replay([update({ status: "sent", attempts: 1 }), { _tag: "Undone" }]),
      replay([{ _tag: "Undone" }, update({ status: "sent", attempts: 1 })]),
    ]).toEqual([{ _tag: "Sent" }, { _tag: "Undone" }]);
  });
});

describe("sendToastView", () => {
  test("the undo window shows Undo with the time left on the bar", () => {
    expect(sendToastView(send({ _tag: "Undoable" }), 2000, "UTC")).toEqual({
      action: null,
      duration: Number.POSITIVE_INFINITY,
      key: "undo",
      progress: { remainingMs: 3000, totalMs: 5000 },
      retryAt: null,
      sendNow: false,
      spinning: true,
      title: "Sending to Ada Lovelace…",
      tone: "busy",
      undoable: true,
    });
  });

  test("past the window the toast keeps spinning without Undo", () => {
    expect(
      sendToastView(send({ _tag: "Undoable" }), 5000, "UTC")
    ).toMatchObject({
      key: "sending",
      undoable: false,
      progress: null,
    });
  });

  test("each outcome gets its own copy and action", () => {
    const reply = {
      kind: "reply" as const,
      threadId: "thr_1",
      message: {
        id: "pending:mout_1",
        from: "",
        fromEmail: "",
        to: "",
        cc: "",
        sentAt: AT(5),
        text: "Hi",
        html: null,
        fromOwner: true,
        deliveryFailures: [],
        attachments: [],
      },
    };
    const views = [
      send({ _tag: "Retrying", retryAt: AT(12) }),
      send({ _tag: "Sent" }),
      send({ _tag: "Sent" }, reply),
      send({ _tag: "Failed", reconnect: true }),
      send({ _tag: "Failed", reconnect: false }),
      send({ _tag: "Undone" }),
      {
        ...send({ _tag: "Scheduled" }),
        sendAt: new Date("1970-01-02T08:00:00Z"),
      },
    ].map((tracked) => {
      const view = sendToastView(tracked, 6000, "UTC");
      return view && [view.title, view.action, view.duration];
    });

    expect(views).toEqual([
      ["Gmail is busy. Retrying in 6s", null, Number.POSITIVE_INFINITY],
      ["Sent to Ada Lovelace", null, 4000],
      ["Sent to Ada Lovelace", "view", 4000],
      ["Not sent. Reconnect Gmail", "reconnect", Number.POSITIVE_INFINITY],
      ["Couldn't send to Ada Lovelace", "openDraft", Number.POSITIVE_INFINITY],
      null,
      ["Sends tomorrow at 8:00 AM", "scheduled", 8000],
    ]);
  });
});

describe("retryTitle", () => {
  test("counts down to the retry and then says it is retrying", () => {
    expect([
      retryTitle(AT(12), 6000),
      retryTitle(AT(12), 11_200),
      retryTitle(AT(12), 12_000),
      retryTitle(AT(12), 15_000),
    ]).toEqual([
      "Gmail is busy. Retrying in 6s",
      "Gmail is busy. Retrying in 1s",
      "Gmail is busy. Retrying now…",
      "Gmail is busy. Retrying now…",
    ]);
  });
});

describe("recipientLabel", () => {
  test("names the first recipient and counts the rest", () => {
    expect([
      recipientLabel(["Ada Lovelace <ada@example.com>"]),
      recipientLabel(["grace@example.com"]),
      recipientLabel(["Ada Lovelace <ada@example.com>", "b@x.io", "c@x.io"]),
      recipientLabel([]),
    ]).toEqual(["Ada Lovelace", "grace", "Ada and 2 more", "your recipient"]);
  });
});

describe("latestUndoable", () => {
  test("picks the newest send still inside its window", () => {
    const older = { ...send({ _tag: "Undoable" }), undoUntil: AT(4) };
    const newer = {
      ...send({ _tag: "Undoable" }),
      outboxId: OutboxId.make("mout_2"),
      undoUntil: AT(6),
    };
    const sent = { ...send({ _tag: "Sent" }), undoUntil: AT(9) };
    expect([
      String(latestUndoable([older, newer, sent], 3000)?.outboxId),
      String(latestUndoable([older, newer, sent], 5000)?.outboxId),
      latestUndoable([older, newer, sent], 6000),
    ]).toEqual(["mout_2", "mout_2", undefined]);
  });
});
