import { expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MailMessageWireId } from "@avazal/schema/mail/wire-ids";
import { canReply, isNoReply } from "@/mail/reader/no-reply";

const message = (fromEmail: string, fromOwner = false): ThreadMessage => ({
  id: MailMessageWireId.make(fromEmail),
  from: fromEmail,
  fromEmail,
  to: "charlie@avazal.com",
  cc: "",
  sentAt: new Date(0),
  text: "",
  html: null,
  fromOwner,
  attachments: [],
});

test("automated senders are recognised by their address", () => {
  expect(isNoReply("no-reply@figma.com")).toBe(true);
  expect(isNoReply("noreply@github.com")).toBe(true);
  expect(isNoReply("DoNotReply@bank.com")).toBe(true);
  expect(isNoReply("maya@northbeam.vc")).toBe(false);
});

test("a thread from a no-reply sender has no composer", () => {
  expect(canReply([message("no-reply@figma.com")])).toBe(false);
  expect(
    canReply([
      message("no-reply@figma.com"),
      message("charlie@avazal.com", true),
    ])
  ).toBe(false);
  expect(canReply([message("maya@northbeam.vc")])).toBe(true);
});
