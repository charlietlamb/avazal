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
          block_id: "refund",
          elements: [
            {
              type: "button",
              text: { type: "plain_text", text: "Approve" },
              style: "primary",
              action_id: "approve_refund",
              value: "rf_42",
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
          {
            action: {
              actionId: "approve_refund",
              blockId: "refund",
              value: "rf_42",
            },
            label: "Approve",
            tone: "primary",
            url: null,
          },
          {
            action: null,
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

  test("renders rich_text blocks in place, in block order", () => {
    expect(
      slackBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Heads up:", style: { bold: true } },
                { type: "text", text: " the close starts Monday." },
              ],
            },
          ],
        },
        {
          type: "section",
          text: { type: "plain_text", text: "Approve refunds by Friday." },
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: { type: "plain_text", text: "Acknowledge" },
            },
          ],
        },
      ]).map((block) => block.kind)
    ).toEqual(["rich", "text", "actions"]);
    expect(
      slackBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "Heads up" }],
            },
          ],
        },
      ])
    ).toEqual([
      {
        kind: "rich",
        text: {
          blocks: [
            { _tag: "Section", inlines: [{ _tag: "Text", text: "Heads up" }] },
          ],
        },
      },
    ]);
  });

  test("parses mrkdwn lists, fences and dates in section text", () => {
    expect(
      slackBlocks([
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "Due <!date^1792922400^{date_short}|26 Oct>\n• one\n```bun test```",
          },
        },
      ])
    ).toEqual([
      {
        kind: "text",
        text: {
          blocks: [
            {
              _tag: "Section",
              inlines: [
                { _tag: "Text", text: "Due " },
                {
                  _tag: "Date",
                  at: new Date(1_792_922_400_000),
                  format: "{date_short}",
                  fallback: "26 Oct",
                },
              ],
            },
            {
              _tag: "List",
              style: "bullet",
              indent: 0,
              items: [[{ _tag: "Text", text: "one" }]],
            },
            { _tag: "Code", inlines: [{ _tag: "Text", text: "bun test" }] },
          ],
        },
      },
    ]);
  });

  test("returns nothing for a payload that is not a block list", () => {
    expect(slackBlocks({ blocks: "nope" })).toEqual([]);
  });
});
