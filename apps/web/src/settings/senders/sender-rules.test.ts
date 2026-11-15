import { describe, expect, test } from "bun:test";
import type { SenderRule } from "@avazal/schema/mail/settings";
import { overrideLabel, senderRuleRows } from "@/settings/senders/sender-rules";

const rule = (senderEmail: string, minute: number): SenderRule => ({
  accountId: "macc_1",
  mailboxEmail: "me@acme.com",
  senderEmail,
  override: { _tag: "SkipInbox" },
  updatedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)),
});

describe("senderRuleRows", () => {
  test("a removed rule keeps its place until the page is left", () => {
    const news = rule("news@digest.example", 3);
    const ads = rule("ads@shop.example", 2);
    const bot = rule("bot@ci.example", 1);
    const rows = senderRuleRows(
      [news, bot],
      new Map([["macc_1:ads@shop.example", ads]])
    );
    expect(rows.map((row) => [row.rule.senderEmail, row.removed])).toEqual([
      ["news@digest.example", false],
      ["ads@shop.example", true],
      ["bot@ci.example", false],
    ]);
  });

  test("a rule restored on the server shows once, as live", () => {
    const ads = rule("ads@shop.example", 2);
    expect(
      senderRuleRows([ads], new Map([["macc_1:ads@shop.example", ads]]))
    ).toEqual([{ key: "macc_1:ads@shop.example", removed: false, rule: ads }]);
  });
});

test("overrideLabel names what the rule does", () => {
  expect(overrideLabel({ _tag: "SkipInbox" })).toBe("Skips the inbox");
  expect(overrideLabel({ _tag: "Move", tab: "updates" })).toBe(
    "Always sorted into Updates"
  );
});
