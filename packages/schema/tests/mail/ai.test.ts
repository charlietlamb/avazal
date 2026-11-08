import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import {
  Classification,
  Draft,
  DraftStatus,
  gapToken,
  gapTokenIds,
  LabelPreview,
  Probability,
  SenderOverride,
  SenderOverrideRequest,
  SmartLabel,
  SmartLabelInput,
  StoredTab,
  Tab,
  ThreadDetail,
  ThreadLabelRequest,
  ThreadRow,
} from "../../src/mail/ai";
import { InboxPage } from "../../src/mail/api/inbox";
import { LabelLimitReached, LabelNameTaken } from "../../src/mail/api/labels";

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
  tab: "waiting",
  labels: ["slbl_investors"],
  waiting: { since: "2026-10-15T09:00:00.000Z", typicalReplyHours: null },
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

  test("Tab and StoredTab literals, with waiting never stored", () => {
    expect(Schema.decodeUnknownSync(Tab)("waiting")).toBe("waiting");
    expect(Schema.decodeUnknownSync(StoredTab)("needs_reply")).toBe(
      "needs_reply"
    );
    expect(Schema.decodeUnknownEither(StoredTab)("waiting")._tag).toBe("Left");
  });

  test("SenderOverride round-trips Move and SkipInbox", () => {
    expect(roundTrip(SenderOverride, { _tag: "Move", tab: "updates" })).toEqual(
      {
        decoded: { _tag: "Move", tab: "updates" },
        encoded: { _tag: "Move", tab: "updates" },
      }
    );
    expect(roundTrip(SenderOverride, { _tag: "SkipInbox" })).toEqual({
      decoded: { _tag: "SkipInbox" },
      encoded: { _tag: "SkipInbox" },
    });
    expect(
      Schema.decodeUnknownEither(SenderOverride)({
        _tag: "Move",
        tab: "waiting",
      })._tag
    ).toBe("Left");
  });

  test("Classification round-trips with a null needsReply and label probabilities", () => {
    const { decoded, encoded } = roundTrip(Classification, {
      messageId: "mmsg_1",
      tab: "other",
      source: "jev",
      fromPerson: 0.8,
      needsReply: null,
      labels: [{ labelId: "slbl_investors", probability: 0.91 }],
    });
    expect(decoded).toBeInstanceOf(Classification);
    expect(encoded).toEqual({
      messageId: "mmsg_1",
      tab: "other",
      source: "jev",
      fromPerson: 0.8,
      needsReply: null,
      labels: [{ labelId: "slbl_investors", probability: 0.91 }],
    });
    expect(
      Schema.decodeUnknownEither(Classification)({
        ...(encoded as object),
        labels: [{ labelId: "investors", probability: 0.91 }],
      })._tag
    ).toBe("Left");
  });

  test("ThreadRow decodes dates and encodes them back to ISO strings", () => {
    const { decoded, encoded } = roundTrip(ThreadRow, rowJson);
    expect(decoded.lastMessageAt).toEqual(new Date("2026-10-18T09:58:00.000Z"));
    expect(decoded.waiting?.since).toEqual(
      new Date("2026-10-15T09:00:00.000Z")
    );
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
        },
      ],
      threads: [{ ...rowJson, sorting: true }],
      counts: { needs_reply: 3, waiting: 1, updates: 12, other: 4 },
      unreadCounts: { needs_reply: 1, waiting: 0, updates: 5, other: 0 },
      labels: [
        {
          id: "slbl_investors",
          name: "Investors",
          description: "Investors writing about the company.",
          color: "violet",
        },
      ],
      labelCounts: { slbl_investors: 2 },
      labelUnreadCounts: { slbl_investors: 1 },
      drafts: 2,
      rescue: 1,
    };
    expect(roundTrip(InboxPage, page).encoded).toEqual(page);
    const { labelCounts } = Schema.decodeUnknownSync(InboxPage)({
      ...page,
      labelCounts: { investors: 2, slbl_hiring: 1 },
    });
    expect(Object.entries(labelCounts)).toEqual([["slbl_hiring", 1]]);
  });

  test("ThreadDetail round-trips the sender override and messages", () => {
    const detail = {
      thread: rowJson,
      sender: {
        email: "maya@fund.example",
        override: { _tag: "SkipInbox" },
        labelOverrides: [{ labelId: "slbl_investors", mode: "always" }],
      },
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
          deliveryFailures: [],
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

  test("SenderOverrideRequest accepts a null override to clear it", () => {
    expect(
      roundTrip(SenderOverrideRequest, { accountId: "macc_1", override: null })
    ).toEqual({
      decoded: { accountId: "macc_1", override: null },
      encoded: { accountId: "macc_1", override: null },
    });
  });

  test("SmartLabelInput trims name and description and caps their lengths", () => {
    const decode = Schema.decodeUnknownEither(SmartLabelInput);
    const valid = {
      name: "  Hiring ",
      description: " Candidates and recruiters. ",
      color: "teal",
    };

    expect(Schema.decodeUnknownSync(SmartLabelInput)(valid)).toEqual({
      name: "Hiring",
      description: "Candidates and recruiters.",
      color: "teal",
    });
    expect(decode({ ...valid, name: "x".repeat(32) })._tag).toBe("Right");
    expect(decode({ ...valid, name: "x".repeat(33) })._tag).toBe("Left");
    expect(decode({ ...valid, name: "   " })._tag).toBe("Left");
    expect(decode({ ...valid, description: "y".repeat(500) })._tag).toBe(
      "Right"
    );
    expect(decode({ ...valid, description: "y".repeat(501) })._tag).toBe(
      "Left"
    );
  });

  test("LabelColor accepts only the palette", () => {
    const decode = Schema.decodeUnknownEither(SmartLabelInput);
    const withColor = (color: string) =>
      decode({ name: "Hiring", description: "Candidates.", color })._tag;

    expect(
      [
        "gray",
        "red",
        "orange",
        "yellow",
        "green",
        "teal",
        "blue",
        "violet",
        "pink",
      ].map(withColor)
    ).toEqual(new Array(9).fill("Right"));
    expect(withColor("purple")).toBe("Left");
  });

  test("SmartLabel round-trips and requires an slbl_ id", () => {
    const label = {
      id: "slbl_hiring",
      name: "Hiring",
      description: "Candidates.",
      color: "teal",
    };
    const { decoded, encoded } = roundTrip(SmartLabel, label);

    expect(decoded).toBeInstanceOf(SmartLabel);
    expect(encoded).toEqual(label);
    expect(
      Schema.decodeUnknownEither(SmartLabel)({ ...label, id: "lbl_hiring" })
        ._tag
    ).toBe("Left");
  });

  test("LabelPreview and ThreadLabelRequest round-trip", () => {
    const preview = {
      scanned: 50,
      matches: [
        {
          messageId: "mmsg_1",
          threadId: "mthr_1",
          subject: "Interview Tuesday?",
          from: "Maya",
          probability: 0.92,
        },
      ],
    };

    expect(roundTrip(LabelPreview, preview).encoded).toEqual(preview);
    expect(roundTrip(ThreadLabelRequest, { apply: false }).encoded).toEqual({
      apply: false,
    });
    expect(roundTrip(ThreadLabelRequest, { apply: null }).encoded).toEqual({
      apply: null,
    });
  });

  test("the two label conflicts encode as distinct tagged errors", () => {
    expect(
      Schema.encodeSync(LabelLimitReached)(new LabelLimitReached())
    ).toEqual({ _tag: "LabelLimitReached" });
    expect(Schema.encodeSync(LabelNameTaken)(new LabelNameTaken())).toEqual({
      _tag: "LabelNameTaken",
    });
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
