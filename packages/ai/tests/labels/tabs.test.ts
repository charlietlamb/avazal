import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/mail/ai";
import { storedTab, threadTab } from "../../src/domain/labels/tabs";

const p = Probability.make;
const NOW = new Date("2026-10-19T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

const answered = (fromPerson: number, needsReply: number | null) =>
  storedTab({
    override: null,
    automated: false,
    deliveryReport: false,
    fromPerson: p(fromPerson),
    needsReply: needsReply === null ? null : p(needsReply),
  });

describe("storedTab", () => {
  test("a delivery report stays out of Updates even when a rule or override would move it", () => {
    const report = {
      automated: true,
      deliveryReport: true,
      fromPerson: p(0.05),
      needsReply: p(0.9),
    };
    expect(storedTab({ ...report, override: null })).toBe("other");
    expect(
      storedTab({ ...report, override: { _tag: "Move", tab: "needs_reply" } })
    ).toBe("other");
  });

  test("a confident person asking for a reply needs a reply", () => {
    expect(answered(0.9, 0.65)).toBe("needs_reply");
    expect(answered(0.31, 0.99)).toBe("needs_reply");
  });

  test("from_person at or below 0.3 is automated", () => {
    expect(answered(0.3, 0.99)).toBe("updates");
    expect(answered(0.05, null)).toBe("updates");
  });

  test("uncertain mail falls back to other, never hidden", () => {
    expect(answered(0.5, 0.64)).toBe("other");
    expect(answered(0.9, null)).toBe("other");
    expect(
      storedTab({
        override: null,
        automated: false,
        deliveryReport: false,
        fromPerson: null,
        needsReply: null,
      })
    ).toBe("other");
  });

  test("a rule hit is automated whatever the answers", () => {
    expect(
      storedTab({
        override: null,
        automated: true,
        deliveryReport: false,
        fromPerson: p(1),
        needsReply: p(1),
      })
    ).toBe("updates");
  });

  test("an override wins over rules and answers", () => {
    expect(
      storedTab({
        override: { _tag: "Move", tab: "needs_reply" },
        automated: true,
        deliveryReport: false,
        fromPerson: p(0),
        needsReply: p(0),
      })
    ).toBe("needs_reply");
    expect(
      storedTab({
        override: { _tag: "SkipInbox" },
        automated: false,
        deliveryReport: false,
        fromPerson: p(1),
        needsReply: p(1),
      })
    ).toBe("updates");
  });
});

describe("threadTab", () => {
  const base = {
    override: null,
    ownerSentLastAt: null,
    latestInboundTab: null,
    now: NOW,
  } as const;

  test("unclassified threads show as other", () => {
    expect(threadTab(base)).toBe("other");
  });

  test("the latest classified inbound tab shows when the sender wrote last", () => {
    expect(threadTab({ ...base, latestInboundTab: "needs_reply" })).toBe(
      "needs_reply"
    );
  });

  test("owner sent last more than two days ago is waiting", () => {
    expect(
      threadTab({
        ...base,
        ownerSentLastAt: hoursAgo(49),
        latestInboundTab: "needs_reply",
      })
    ).toBe("waiting");
  });

  test("owner sent last within two days is other", () => {
    expect(
      threadTab({
        ...base,
        ownerSentLastAt: hoursAgo(47),
        latestInboundTab: "needs_reply",
      })
    ).toBe("other");
  });

  test("owner sent last more than thirty days ago stops waiting", () => {
    expect(
      threadTab({
        ...base,
        ownerSentLastAt: hoursAgo(24 * 30 + 1),
        latestInboundTab: "needs_reply",
      })
    ).toBe("other");
  });

  test("a Move override wins over waiting", () => {
    expect(
      threadTab({
        ...base,
        override: { _tag: "Move", tab: "updates" },
        ownerSentLastAt: hoursAgo(100),
      })
    ).toBe("updates");
  });

  test("SkipInbox excludes the thread", () => {
    expect(
      threadTab({
        ...base,
        override: { _tag: "SkipInbox" },
        latestInboundTab: "needs_reply",
      })
    ).toBeNull();
  });
});
