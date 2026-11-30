import { describe, expect, test } from "bun:test";
import { growth, LINEAR_GROWTH } from "@avazal/schema/testing/growth";
import { FastCheck as fc } from "effect";
import { slackBlocks } from "@/chat/app-content/slack/slack-blocks";

const SEED = 20_261_129;
const value = fc.oneof(
  fc.string({ maxLength: 10 }),
  fc.constantFrom(
    "*Label*\nvalue",
    "<https://x.co|*b*>",
    "```code```",
    "• item",
    `1${" ".repeat(5000)}x`,
    1e20,
    Number.NaN,
    -1,
    null,
    true
  ),
  fc.double()
);
const textObject = fc.record({
  type: fc.constantFrom("plain_text", "mrkdwn", "nope"),
  text: value,
});
const leaf = fc.oneof(value, textObject);
const blockish = fc.letrec((tie) => ({
  node: fc.oneof(
    { depthSize: "small" },
    leaf,
    fc.record(
      {
        type: fc.constantFrom(
          "section",
          "header",
          "context",
          "actions",
          "divider",
          "image",
          "rich_text",
          "table",
          "markdown",
          "input",
          "card",
          "plan",
          "task_card",
          "mystery"
        ),
        text: leaf,
        fields: fc.array(textObject, { maxLength: 3 }),
        elements: fc.array(tie("node"), { maxLength: 3 }),
        rows: fc.array(fc.array(tie("node"), { maxLength: 3 }), {
          maxLength: 3,
        }),
        accessory: tie("node"),
        block_id: value,
        image_url: value,
      },
      { requiredKeys: ["type"] }
    )
  ),
})).node;

describe("slackBlocks properties", () => {
  test("never throws on arbitrary block payloads", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.array(blockish, { maxLength: 5 }), fc.anything()),
        (payload) => {
          expect(Array.isArray(slackBlocks(payload))).toBe(true);
        }
      ),
      { seed: SEED, numRuns: 2000 }
    );
  });

  test("checks a spaced-out numeric-looking table cell in linear time", () => {
    const raw = (text: string) => ({ type: "raw_text", text });
    expect(
      growth((scale) => {
        const table = [
          {
            type: "table",
            rows: [[raw("Amount")], [raw(`1${" ".repeat(5000 * scale)}x`)]],
          },
        ];
        return () => slackBlocks(table);
      })
    ).toBeLessThan(LINEAR_GROWTH);
  });
});
