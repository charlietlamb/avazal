import { describe, expect, test } from "bun:test";
import { firstSync, syncStatus } from "@/mail/data/mailbox-status";

const mailbox = (
  status: string,
  sorting: { sorted: number; total: number } | null = null
) => ({
  id: status,
  email: "charlie@avazal.test",
  status,
  statusReason: null,
  sorting,
});

describe("syncStatus", () => {
  test("shows sorted counts and progress while sorting", () => {
    const status = syncStatus([
      mailbox("Backfilling", { sorted: 1240, total: 2000 }),
    ]);
    expect(status?.detail).toBe("1,240 / 2,000");
    expect(status?.progress).toBe(0.62);
  });

  test("a healthy or missing mailbox shows nothing", () => {
    expect([syncStatus([mailbox("Live")]), syncStatus([])]).toEqual([
      null,
      null,
    ]);
  });

  test("the most urgent mailbox wins and only reauth asks to reconnect", () => {
    expect(
      syncStatus([
        mailbox("Live"),
        mailbox("Backfilling"),
        mailbox("ReauthRequired"),
      ])
    ).toEqual({
      label: "Gmail needs reconnecting",
      needsReconnect: true,
      tone: "error",
    });
    expect(syncStatus([mailbox("Backfilling"), mailbox("Connecting")])).toEqual(
      {
        label: "Importing the last 30 days",
        needsReconnect: false,
        tone: "progress",
      }
    );
  });

  test("an import counts sorted mail until every message has a tab", () => {
    expect([
      syncStatus([mailbox("Backfilling", { sorted: 120, total: 300 })])?.label,
      syncStatus([mailbox("Live", { sorted: 299, total: 300 })])?.label,
      syncStatus([mailbox("Backfilling", { sorted: 0, total: 0 })])?.label,
      syncStatus([mailbox("Degraded", { sorted: 1, total: 300 })])?.label,
    ]).toEqual([
      "Sorting",
      "Sorting",
      "Importing the last 30 days",
      "Sync delayed",
    ]);
  });

  test("settings rows without progress still read the status", () => {
    expect(
      syncStatus([{ status: "Backfilling" }, { status: "Live" }])?.label
    ).toBe("Importing the last 30 days");
  });
});

describe("rejection notice", () => {
  const now = new Date("2026-10-19T12:00:00Z");
  const hoursAgo = (hours: number) =>
    new Date(now.getTime() - hours * 60 * 60 * 1000);
  const notice = (
    lastRejectedAt: Date | null,
    acknowledgedAt: Date | null = null
  ) => ({ lastRejectedAt, acknowledgedAt, now });

  test("a recent unseen policy rejection links to Sending health below Degraded", () => {
    expect(syncStatus([mailbox("Live")], notice(hoursAgo(5)))).toEqual({
      label: "Some mail was rejected",
      needsReconnect: false,
      tone: "warning",
      href: "/settings/sending-health",
    });
    expect(syncStatus([mailbox("Degraded")], notice(hoursAgo(5)))?.label).toBe(
      "Sync delayed"
    );
  });

  test("seen, old or absent rejections show nothing", () => {
    expect(
      syncStatus([mailbox("Live")], notice(hoursAgo(5), hoursAgo(1)))
    ).toBeNull();
    expect(syncStatus([mailbox("Live")], notice(hoursAgo(24 * 8)))).toBeNull();
    expect(syncStatus([mailbox("Live")], notice(null))).toBeNull();
  });
});

describe("firstSync", () => {
  test("a mailbox still importing outranks one that is sorting", () => {
    expect(
      firstSync([
        { status: "Live", sorting: { sorted: 3, total: 10 } },
        { status: "Backfilling", sorting: null },
      ])
    ).toBe("importing");
  });

  test("sorting lasts until every thread is sorted", () => {
    expect(
      firstSync([{ status: "Live", sorting: { sorted: 3, total: 10 } }])
    ).toBe("sorting");
    expect(
      firstSync([{ status: "Live", sorting: { sorted: 10, total: 10 } }])
    ).toBe(null);
  });
});
