import { describe, expect, test } from "bun:test";
import type { Thread } from "@avazal/schema/mail";
import { DateTime } from "effect";
import { skipInboxLabel, updateSenderLine } from "@/mail/update-sender-line";

const now = DateTime.unsafeMake("2025-10-18T10:00:00Z");

const thread = {
  messages: [
    {
      from: { name: "Stripe", email: "notifications@stripe.com" },
      sentAt: DateTime.unsafeMake("2025-10-18T08:31:00Z"),
    },
  ],
} as unknown as Thread;

describe("update sender line", () => {
  test("joins name, email and time", () => {
    expect(updateSenderLine(thread, now)).toBe(
      "Stripe · notifications@stripe.com · 8:31 AM"
    );
  });

  test("builds the skip label", () => {
    expect(skipInboxLabel("Stripe payouts")).toBe(
      "Skip inbox for Stripe payouts"
    );
  });
});
