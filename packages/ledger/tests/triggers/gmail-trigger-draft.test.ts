import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { WorkId } from "../../src/schema/ids";
import { GMAIL_RESULT, LedgerTriggerDraft } from "../../src/schema/trigger";

const valid = Schema.is(LedgerTriggerDraft);
const gmail = {
  name: "Inbox reminder",
  prompt: "Send me an update",
  routes: [{ _tag: "Me" }],
  scope: "personal",
  when: { sources: [{ _tag: "GmailReceived", mailboxId: "inbox" }] },
} as const;

describe("Gmail trigger drafts", () => {
  test("accepts a private prompt and keeps the legacy fixed-result shape", () => {
    const legacy = [{ _tag: "InAvazal" }];
    expect(valid(gmail)).toBe(true);
    expect(valid({ ...gmail, routes: legacy, prompt: GMAIL_RESULT })).toBe(
      true
    );
    expect(valid({ ...gmail, routes: legacy })).toBe(false);
  });

  test("rejects destinations and context that could expose private mail", () => {
    expect(valid({ ...gmail, scope: "organization" })).toBe(false);
    expect(valid({ ...gmail, condition: "Only when urgent" })).toBe(false);
    expect(
      valid({
        ...gmail,
        prompt: "Send to #general",
        refs: [
          { kind: "channel", id: "C123", label: "general", start: 8, end: 16 },
        ],
      })
    ).toBe(false);
    expect(
      valid({
        ...gmail,
        origin: { chainId: WorkId.make(`wrk_${"a".repeat(26)}`) },
      })
    ).toBe(false);
  });
});
