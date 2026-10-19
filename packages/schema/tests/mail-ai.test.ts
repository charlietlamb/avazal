import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { InboxPage } from "../src/mail";
import {
  Classification,
  Probability,
  SenderOverride,
  SenderOverrideRequest,
  StoredTab,
  Tab,
  ThreadDetail,
  ThreadRow,
} from "../src/mail-ai";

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
  tab: "waiting",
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

  test("Classification round-trips with a null needsReply", () => {
    const { decoded, encoded } = roundTrip(Classification, {
      messageId: "mmsg_1",
      tab: "other",
      source: "jev",
      fromPerson: 0.8,
      needsReply: null,
    });
    expect(decoded).toBeInstanceOf(Classification);
    expect(encoded).toEqual({
      messageId: "mmsg_1",
      tab: "other",
      source: "jev",
      fromPerson: 0.8,
      needsReply: null,
    });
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
        },
      ],
      threads: [rowJson],
      counts: { needs_reply: 3, waiting: 1, updates: 12, other: 4 },
    };
    expect(roundTrip(InboxPage, page).encoded).toEqual(page);
  });

  test("ThreadDetail round-trips the sender override and messages", () => {
    const detail = {
      thread: rowJson,
      sender: { email: "maya@fund.example", override: { _tag: "SkipInbox" } },
      messages: [
        {
          id: "mmsg_1",
          from: "Maya",
          fromEmail: "maya@fund.example",
          to: "me@acme.test",
          cc: "",
          sentAt: "2026-10-15T08:00:00.000Z",
          text: "Can you sign by Friday?",
          fromOwner: false,
        },
      ],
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
});
