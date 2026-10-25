import { describe, expect, test } from "bun:test";
import { slackBlocks } from "@/chat/app-content/slack-blocks";

describe("slackBlocks", () => {
  test("maps header, labelled fields, actions and unknown blocks", () => {
    expect(
      slackBlocks([
        {
          type: "header",
          text: { type: "plain_text", text: "Refund request" },
        },
        {
          type: "section",
          fields: [{ type: "mrkdwn", text: "*Amount*\n$1,200.00" }],
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: { type: "plain_text", text: "Approve" },
              style: "primary",
            },
            {
              type: "button",
              text: { type: "plain_text", text: "View diff" },
              url: "https://example.com/diff",
            },
            { type: "overflow", options: [] },
            { type: "static_select" },
          ],
        },
        { type: "chart", data: [] },
      ])
    ).toEqual([
      { kind: "heading", text: "Refund request" },
      {
        kind: "fields",
        fields: [
          {
            label: "Amount",
            value: {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [{ _tag: "Text", text: "$1,200.00" }],
                },
              ],
            },
          },
        ],
      },
      {
        kind: "actions",
        buttons: [
          { label: "Approve", tone: "primary", url: null },
          {
            label: "View diff",
            tone: "default",
            url: "https://example.com/diff",
          },
        ],
        hidden: 1,
        overflow: true,
      },
      { kind: "unknown", label: "A chart block" },
    ]);
  });

  test("returns nothing for a payload that is not a block list", () => {
    expect(slackBlocks({ blocks: "nope" })).toEqual([]);
  });
});
