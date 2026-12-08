import { describe, expect, test } from "bun:test";
import { MailAccountId } from "@avazal/schema/mail/events";
import { grantsOf } from "@avazal/schema/providers/capability";
import { mailboxRowView } from "@/settings/mailboxes/mailbox-row";

const mailbox = {
  id: MailAccountId.make("macc_1"),
  email: "charlie@acme.com",
  provider: "gmail",
  status: "Live",
  statusReason: null,
  connection: { providerId: "gmail", accountId: "123" },
  grants: grantsOf("https://www.googleapis.com/auth/gmail.modify"),
};

describe("mailboxRowView", () => {
  test("a healthy Gmail mailbox can be disconnected but needs no reconnect", () => {
    expect(mailboxRowView(mailbox)).toEqual({
      title: "charlie@acme.com",
      description: "Gmail",
      status: { label: "Up to date", tone: "ok" },
      canReconnect: false,
      canDisconnect: true,
      canReimport: true,
    });
  });

  test("a mailbox that lost access asks to reconnect", () => {
    expect(
      mailboxRowView({ ...mailbox, status: "ReauthRequired" })
    ).toMatchObject({
      description: "Gmail needs reconnecting",
      status: { label: "Needs action", tone: "error" },
      canReconnect: true,
    });
  });

  test("the sandbox mailbox has no account to unlink", () => {
    expect(
      mailboxRowView({
        ...mailbox,
        email: null,
        provider: "sandbox",
        connection: null,
      })
    ).toEqual({
      title: "Test mailbox",
      description: "Test mailbox",
      status: { label: "Up to date", tone: "ok" },
      canReconnect: false,
      canDisconnect: false,
      canReimport: true,
    });
  });

  test("only a live, backfilling or degraded mailbox can be re-imported", () => {
    const reimportable = (status: string) =>
      mailboxRowView({ ...mailbox, status }).canReimport;
    expect(reimportable("Live")).toBe(true);
    expect(reimportable("Backfilling")).toBe(true);
    expect(reimportable("Degraded")).toBe(true);
    expect(reimportable("Connecting")).toBe(false);
    expect(reimportable("ReauthRequired")).toBe(false);
    expect(reimportable("Disconnected")).toBe(false);
  });
});
