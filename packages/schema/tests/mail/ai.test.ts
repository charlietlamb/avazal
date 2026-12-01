import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { Probability } from "../../src/ai/probability";
import {
  Classification,
  Draft,
  DraftStatus,
  gapToken,
  gapTokenIds,
  Tab,
  ThreadDetail,
  ThreadRow,
} from "../../src/mail/ai";
import { InboxPage } from "../../src/mail/api/inbox";

const roundTrip = <A, I>(schema: Schema.Schema<A, I>, encoded: unknown) => {
  const decoded = Schema.decodeUnknownSync(schema)(encoded);
  const encodedBack: unknown = Schema.encodeSync(schema)(decoded);
  return { decoded, encoded: encodedBack };
};

const rowJson = {
  id: "mthr_1",
  accountId: "macc_1",
  subject: "Term sheet",
  snippet: "Can you sign by Friday?",
  from: "Maya",
  fromEmail: "maya@fund.example",
  unread: true,
  lastMessageAt: "2026-10-18T09:58:00.000Z",
  messageCount: 2,
  tab: "needs_reply",
};

describe("mail-ai schemas", () => {
  test("Probability accepts 0 to 1 and rejects outside", () => {
    expect(Schema.decodeUnknownSync(Probability)(0.65)).toBe(
      Probability.make(0.65)
    );
    expect(Schema.decodeUnknownSync(Probability)(0)).toBe(Probability.make(0));
    expect(Schema.decodeUnknownSync(Probability)(1)).toBe(Probability.make(1));
    expect(Schema.decodeUnknownEither(Probability)(1.01)._tag).toBe("Left");
    expect(Schema.decodeUnknownEither(Probability)(-0.01)._tag).toBe("Left");
  });

  test("Tab accepts the three stored tabs and rejects waiting", () => {
    expect(Schema.decodeUnknownSync(Tab)("needs_reply")).toBe("needs_reply");
    expect(Schema.decodeUnknownEither(Tab)("waiting")._tag).toBe("Left");
  });

  test("Classification round-trips with a null needsReply", () => {
    const classification = {
      messageId: "mmsg_1",
      tab: "other",
      source: "jev",
      fromPerson: 0.8,
      needsReply: null,
    };
    const { decoded, encoded } = roundTrip(Classification, classification);
    expect(decoded).toBeInstanceOf(Classification);
    expect(encoded).toEqual(classification);
    expect(
      Schema.decodeUnknownEither(Classification)({
        ...classification,
        source: "override",
      })._tag
    ).toBe("Left");
  });

  test("ThreadRow decodes dates and encodes them back to ISO strings", () => {
    const { decoded, encoded } = roundTrip(ThreadRow, rowJson);
    expect(decoded.lastMessageAt).toEqual(new Date("2026-10-18T09:58:00.000Z"));
    expect(encoded).toEqual(rowJson);
  });

  test("InboxPage round-trips mailboxes, rows, and counts", () => {
    const page = {
      mailboxes: [
        {
          id: "macc_1",
          email: "me@acme.test",
          status: "Live",
          statusReason: null,
          sorting: { sorted: 120, total: 300 },
          needsReply: 3,
        },
      ],
      threads: [{ ...rowJson, sorting: true }],
      counts: { needs_reply: 3, updates: 12, other: 4 },
      unreadCounts: { needs_reply: 1, updates: 5, other: 0 },
      drafts: 2,
    };
    expect(roundTrip(InboxPage, page).encoded).toEqual(page);
  });

  test("ThreadDetail round-trips messages and the draft", () => {
    const detail = {
      thread: rowJson,
      messages: [
        {
          id: "mmsg_1",
          from: "Maya",
          fromEmail: "maya@fund.example",
          to: "me@acme.test",
          cc: "",
          sentAt: "2026-10-15T08:00:00.000Z",
          text: "Can you sign by Friday?",
          html: "<p>Can you sign by <b>Friday</b>?</p>",
          fromOwner: false,
          attachments: [
            {
              filename: "Term sheet.pdf",
              contentType: "application/pdf",
              size: 48_211,
            },
          ],
        },
      ],
      draft: {
        id: "mdrf_1",
        status: {
          _tag: "Ready",
          draft: {
            body: "Yes, by {{gap:1}}.",
            gaps: [{ id: 1, label: "day", question: "Which day?" }],
          },
        },
        heldSend: null,
        editedBody: null,
        regenerationFailedAt: null,
        signature: "Olive Owner",
        recipients: { to: ["Maya <maya@fund.example>"], cc: [] },
        attachments: [],
        acceptance: null,
        times: null,
      },
    };
    expect(roundTrip(ThreadDetail, detail).encoded).toEqual(detail);
  });
});

const decodeDraft = Schema.decodeUnknownEither(Draft);
const gap = (id: number) => ({ id, label: "send time", question: "When?" });

describe("draft schemas", () => {
  test("gapToken writes the token gapTokenIds reads back", () => {
    expect(gapToken(3)).toBe("{{gap:3}}");
    expect(gapTokenIds(`a ${gapToken(2)} b ${gapToken(10)}`)).toEqual([2, 10]);
  });

  test("Draft accepts a body whose gap tokens match its gaps one to one", () => {
    const draft = Schema.decodeUnknownSync(Draft)({
      body: "I can do {{gap:1}} or {{gap:2}}, and {{gap:1}} again.",
      gaps: [gap(1), gap(2)],
    });
    expect([draft.body, draft.gaps.map((each) => each.id)]).toEqual([
      "I can do {{gap:1}} or {{gap:2}}, and {{gap:1}} again.",
      [1, 2],
    ]);
  });

  test("Draft rejects a token without a gap, a gap without a token, duplicate gap ids, and an empty body", () => {
    expect(
      [
        { body: "At {{gap:1}} and {{gap:2}}.", gaps: [gap(1)] },
        { body: "At {{gap:1}}.", gaps: [gap(1), gap(2)] },
        { body: "At {{gap:1}}.", gaps: [gap(1), gap(1)] },
        { body: "", gaps: [] },
      ].map((input) => decodeDraft(input)._tag)
    ).toEqual(["Left", "Left", "Left", "Left"]);
  });

  test("DraftStatus round-trips every variant, with Stale's before date as an ISO string", () => {
    const draft = { body: "See you at {{gap:1}}.", gaps: [gap(1)] };
    const statuses = [
      { _tag: "Ready", draft },
      {
        _tag: "Stale",
        draft,
        before: {
          messageId: "mmsg_2",
          from: "Maya",
          at: "2026-10-18T09:58:00.000Z",
        },
      },
      { _tag: "Sent", edited: true },
      { _tag: "Discarded" },
      { _tag: "Failed", reason: "check:unknown_number" },
    ];
    expect(
      statuses.map((status) => roundTrip(DraftStatus, status).encoded)
    ).toEqual(statuses);
  });
});
