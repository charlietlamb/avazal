import { describe, expect, test } from "bun:test";
import { grantsOf } from "@avazal/schema/deliverability";
import { mailboxRowView } from "@/settings/mailbox-row";

const mailbox = {
  id: "macc_1",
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
    });
  });
});
