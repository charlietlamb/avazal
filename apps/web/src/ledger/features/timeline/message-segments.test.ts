import { expect, test } from "bun:test";
import { messageSegments } from "@/ledger/features/timeline/message-segments";

test("a written mention becomes its own segment", () => {
  expect(messageSegments("@Charlie can you check the retries?")).toEqual([
    { mention: true, text: "@Charlie" },
    { mention: false, text: " can you check the retries?" },
  ]);
});

test("a Slack mention reads as its label, or its id without one", () => {
  expect(messageSegments("ping <@U01ABC|maya> and <@W02XYZ>")).toEqual([
    { mention: false, text: "ping " },
    { mention: true, text: "@maya" },
    { mention: false, text: " and " },
    { mention: true, text: "@W02XYZ" },
  ]);
});

test("an email address is not a mention", () => {
  expect(messageSegments("mail dan@acme.com")).toEqual([
    { mention: false, text: "mail dan@acme.com" },
  ]);
});

test("text without mentions stays one segment", () => {
  expect(messageSegments("picking it up")).toEqual([
    { mention: false, text: "picking it up" },
  ]);
});
