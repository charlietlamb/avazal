import { describe, expect, test } from "bun:test";
import { syncStatus } from "@/mail/mailbox-status";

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
      "Importing · 120 of 300 sorted",
      "Importing · 299 of 300 sorted",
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
