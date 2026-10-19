import { describe, expect, test } from "bun:test";
import { rescueCandidate } from "../src/domain/spam-rescue";

const NOW = new Date("2026-10-19T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const account = { now: NOW, contacts: new Set(["maya@northwind.vc"]) };

describe("rescueCandidate", () => {
  const cases: [string, string[], number, string, boolean][] = [
    [
      "a known contact in spam this week",
      ["SPAM", "UNREAD"],
      2,
      "maya@northwind.vc",
      true,
    ],
    ["case does not matter", ["SPAM"], 2, "Maya@Northwind.vc", true],
    ["exactly 30 days old", ["SPAM"], 30, "maya@northwind.vc", true],
    ["older than 30 days", ["SPAM"], 31, "maya@northwind.vc", false],
    ["a stranger", ["SPAM"], 1, "promo@deals.example", false],
    ["already out of spam", ["INBOX"], 1, "maya@northwind.vc", false],
  ];
  for (const [name, labels, age, sender, expected] of cases) {
    test(`${name}: ${expected}`, () => {
      expect(
        rescueCandidate({ labels, receivedAt: daysAgo(age), sender }, account)
      ).toBe(expected);
    });
  }
});
