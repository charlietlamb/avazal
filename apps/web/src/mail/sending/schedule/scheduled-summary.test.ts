import { describe, expect, test } from "bun:test";
import { MailAccountId } from "@avazal/schema/mail/events";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import {
  scheduledRecipients,
  summarizeScheduled,
} from "@/mail/sending/schedule/scheduled-summary";

const send = {
  id: OutboxId.make("mout_1"),
  accountId: MailAccountId.make("macc_1"),
  source: "compose" as const,
  sourceId: "mcmp_1",
  status: "scheduled" as const,
  sendAt: new Date("2026-10-20T07:00:00Z"),
  subject: "Board deck",
  to: [
    { email: EmailAddress.make("ada@example.com"), name: "Ada Lovelace" },
    { email: EmailAddress.make("grace@example.com") },
  ],
  body: "\nHere is the deck.\n\n-- \nCharlie",
  attachments: [],
  error: null,
};

describe("scheduled send summary", () => {
  test("lists bare addresses as written, names them like compose drafts, and previews the first line", () => {
    expect([summarizeScheduled(send), scheduledRecipients(send)]).toEqual([
      {
        to: "To Ada Lovelace +1",
        subject: "Board deck",
        preview: "Here is the deck.",
      },
      ["Ada Lovelace <ada@example.com>", "grace@example.com"],
    ]);
  });
});
