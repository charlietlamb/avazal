import { describe, expect, test } from "bun:test";
import { syncStatus } from "@/mail/mailbox-status";

const mailbox = (status: string) => ({
  id: status,
  email: "charlie@avazal.test",
  status,
  statusReason: null,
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
});
