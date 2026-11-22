import { describe, expect, test } from "bun:test";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { slackBlocks } from "@/chat/app-content/slack/slack-blocks";

const plain = (text: string) => ({ type: "plain_text", text });
const section = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

describe("slackBlocks", () => {
  test("maps header, labelled fields, actions and unknown blocks", () => {
    expect(
      slackBlocks([
        { type: "header", text: plain("Refund request") },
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
              text: plain("Approve"),
              style: "primary",
              action_id: "approve_refund",
              value: "rf_42",
            },
            {
              type: "button",
              text: plain("View diff"),
              url: "https://example.com/diff",
            },
          ],
        },
        { type: "chart", data: [] },
      ])
    ).toEqual([
      { kind: "heading", text: "Refund request" },
      {
        kind: "fields",
        fields: [{ label: "Amount", value: section("$1,200.00") }],
      },
      {
        kind: "actions",
        controls: [
          {
            kind: "button",
            button: {
              action: {
                actionId: "approve_refund",
                blockId: "refund",
                value: "rf_42",
              },
              confirm: null,
              label: "Approve",
              tone: "primary",
              url: null,
            },
          },
          {
            kind: "button",
            button: {
              action: null,
              confirm: null,
              label: "View diff",
              tone: "default",
              url: "https://example.com/diff",
            },
          },
        ],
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
              elements: [{ type: "text", text: "Heads up" }],
            },
          ],
        },
        { type: "section", text: plain("Approve refunds by Friday.") },
        { type: "divider" },
      ])
    ).toEqual([
      { kind: "rich", text: section("Heads up") },
      {
        kind: "text",
        text: section("Approve refunds by Friday."),
        accessory: null,
      },
      { kind: "divider" },
    ]);
  });

  test("drops an accessory button that repeats a link in the section", () => {
    const button = (url: string) => ({
      type: "button",
      text: plain("Review"),
      url,
    });
    const [repeated] = slackBlocks([
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "I opened a fix PR: <https://github.com/acme/app/pull/1|#1>",
        },
        accessory: button("https://github.com/acme/app/pull/1/"),
      },
    ]);
    const [distinct] = slackBlocks([
      {
        type: "section",
        text: { type: "mrkdwn", text: "Deploy finished" },
        accessory: button("https://ci.acme.dev/runs/9"),
      },
    ]);
    expect(repeated).toMatchObject({ kind: "text", accessory: null });
    expect(distinct).toMatchObject({
      kind: "text",
      accessory: { kind: "button" },
    });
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
        accessory: null,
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

  test("keeps section accessories: image, button and overflow", () => {
    const blocks = slackBlocks([
      {
        type: "section",
        text: plain("Net revenue grew"),
        accessory: {
          type: "image",
          image_url: "https://img/chart.png",
          alt_text: "chart",
        },
      },
      {
        type: "section",
        block_id: "bil",
        text: plain("BIL-212"),
        accessory: {
          type: "overflow",
          action_id: "more",
          options: [
            { text: plain("Escalate"), value: "escalate" },
            {
              text: plain("Open in Stripe"),
              value: "stripe",
              url: "https://stripe.com",
            },
          ],
        },
      },
    ]);
    expect(
      blocks.map((block) => block.kind === "text" && block.accessory)
    ).toEqual([
      { kind: "image", url: "https://img/chart.png", alt: "chart" },
      {
        kind: "overflow",
        action: { actionId: "more", blockId: "bil", value: null },
        confirm: null,
        options: [
          {
            label: "Escalate",
            value: "escalate",
            description: null,
            url: null,
          },
          {
            label: "Open in Stripe",
            value: "stripe",
            description: null,
            url: "https://stripe.com",
          },
        ],
      },
    ]);
  });

  test("decodes selects, pickers, choices and a confirm object", () => {
    const [actions] = slackBlocks([
      {
        type: "actions",
        block_id: "triage",
        elements: [
          {
            type: "static_select",
            action_id: "priority",
            placeholder: plain("Priority"),
            options: [{ text: plain("Urgent"), value: "urgent" }],
          },
          {
            type: "users_select",
            action_id: "assignee",
            initial_user: "U0MAYA",
          },
          {
            type: "multi_static_select",
            action_id: "labels",
            option_groups: [
              { options: [{ text: plain("Billing"), value: "billing" }] },
            ],
            initial_options: [{ text: plain("Billing"), value: "billing" }],
          },
          { type: "datepicker", action_id: "due", initial_date: "2026-10-31" },
          { type: "timepicker", action_id: "at", initial_time: "17:00" },
          {
            type: "button",
            text: plain("Reject"),
            style: "danger",
            action_id: "reject",
            confirm: {
              title: plain("Reject this deploy?"),
              text: plain("It stays on staging."),
              confirm: plain("Reject"),
              deny: plain("Cancel"),
              style: "danger",
            },
          },
          {
            type: "checkboxes",
            action_id: "done",
            options: [{ text: plain("Reconcile"), value: "reconcile" }],
            initial_options: [{ text: plain("Reconcile"), value: "reconcile" }],
          },
        ],
      },
    ]);
    expect(actions?.kind === "actions" ? actions.controls : null).toEqual([
      {
        kind: "select",
        select: {
          source: "static",
          multi: false,
          action: { actionId: "priority", blockId: "triage", value: null },
          confirm: null,
          options: [
            { label: "Urgent", value: "urgent", description: null, url: null },
          ],
          initial: [],
          placeholder: "Priority",
        },
      },
      {
        kind: "select",
        select: {
          source: "users",
          multi: false,
          action: { actionId: "assignee", blockId: "triage", value: null },
          confirm: null,
          options: [],
          initial: ["U0MAYA"],
          placeholder: null,
        },
      },
      {
        kind: "select",
        select: {
          source: "static",
          multi: true,
          action: { actionId: "labels", blockId: "triage", value: null },
          confirm: null,
          options: [
            {
              label: "Billing",
              value: "billing",
              description: null,
              url: null,
            },
          ],
          initial: ["billing"],
          placeholder: null,
        },
      },
      {
        kind: "picker",
        picker: "date",
        action: { actionId: "due", blockId: "triage", value: null },
        initial: "2026-10-31",
        placeholder: null,
      },
      {
        kind: "picker",
        picker: "time",
        action: { actionId: "at", blockId: "triage", value: null },
        initial: "17:00",
        placeholder: null,
      },
      {
        kind: "button",
        button: {
          action: { actionId: "reject", blockId: "triage", value: null },
          confirm: {
            title: "Reject this deploy?",
            text: "It stays on staging.",
            confirm: "Reject",
            deny: "Cancel",
            danger: true,
          },
          label: "Reject",
          tone: "danger",
          url: null,
        },
      },
      {
        kind: "choices",
        style: "checkboxes",
        action: { actionId: "done", blockId: "triage", value: null },
        options: [
          {
            label: "Reconcile",
            value: "reconcile",
            description: null,
            url: null,
          },
        ],
        selected: ["reconcile"],
      },
    ]);
  });

  test("decodes input blocks with labels", () => {
    expect(
      slackBlocks([
        {
          type: "input",
          block_id: "what",
          label: plain("What was it for?"),
          element: {
            type: "plain_text_input",
            action_id: "what",
            placeholder: plain("Dinner"),
          },
        },
        {
          type: "input",
          label: plain("Notes"),
          optional: true,
          hint: plain("Anything finance should know"),
          element: { type: "plain_text_input", multiline: true },
        },
        {
          type: "input",
          label: plain("Amount"),
          element: { type: "number_input", initial_value: "184.20" },
        },
        {
          type: "input",
          label: plain("Email"),
          element: { type: "email_text_input" },
        },
        {
          type: "input",
          label: plain("Link"),
          element: { type: "url_text_input" },
        },
      ]).map((block) =>
        block.kind === "input" && block.control.kind === "input"
          ? [
              block.label,
              block.optional,
              block.hint,
              block.control.input,
              block.control.multiline,
              block.control.initial,
              block.control.placeholder,
            ]
          : null
      )
    ).toEqual([
      ["What was it for?", false, null, "text", false, null, "Dinner"],
      ["Notes", true, "Anything finance should know", "text", true, null, null],
      ["Amount", false, null, "number", false, "184.20", null],
      ["Email", false, null, "email", false, null, null],
      ["Link", false, null, "url", false, null, null],
    ]);
  });

  test("keeps the image's reported size", () => {
    expect(
      slackBlocks([
        {
          type: "image",
          image_url: "https://media.giphy.com/salute.gif",
          alt_text: "salute",
          image_width: 480,
          image_height: 204,
        },
      ])
    ).toStrictEqual([
      {
        kind: "image",
        alt: "salute",
        title: null,
        size: { width: 480, height: 204 },
        source: { kind: "url", url: "https://media.giphy.com/salute.gif" },
      },
    ]);
  });

  test("reads image titles, slack_file images and context images", () => {
    expect(
      slackBlocks([
        {
          type: "image",
          title: plain("MRR, last 12 weeks"),
          image_url: "https://img/mrr.png",
          alt_text: "MRR",
        },
        { type: "image", slack_file: { id: "F0CHART" }, alt_text: "chart" },
        {
          type: "image",
          slack_file: {
            url: "https://files.slack.com/files-pri/T0TEAM-F0INVOICE/invoice.png",
          },
          alt_text: "invoice",
        },
        {
          type: "image",
          image_url:
            "https://files.slack.com/files-pri/T0TEAM-F0STRIPE/stripe.png",
          alt_text: "stripe",
        },
        {
          type: "context",
          elements: [
            { type: "image", image_url: "https://img/a.png", alt_text: "A" },
            { type: "mrkdwn", text: "Autumn" },
            { type: "plain_text", text: "updated 08:00" },
          ],
        },
      ])
    ).toEqual([
      {
        kind: "image",
        alt: "MRR",
        title: "MRR, last 12 weeks",
        source: { kind: "url", url: "https://img/mrr.png" },
      },
      {
        kind: "image",
        alt: "chart",
        title: null,
        source: { kind: "file", fileId: "F0CHART" },
      },
      {
        kind: "image",
        alt: "invoice",
        title: null,
        source: { kind: "file", fileId: "F0INVOICE" },
      },
      {
        kind: "image",
        alt: "stripe",
        title: null,
        source: { kind: "file", fileId: "F0STRIPE" },
      },
      {
        kind: "context",
        elements: [
          { kind: "image", url: "https://img/a.png", alt: "A" },
          {
            kind: "text",
            text: {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [
                    { _tag: "Text", text: "Autumn" },
                    { _tag: "Text", text: " " },
                    { _tag: "Text", text: "updated 08:00" },
                  ],
                },
              ],
            },
          },
        ],
      },
    ]);
  });

  test("decodes a table into a data table with numeric sorts and alignment", () => {
    const [block] = slackBlocks([
      {
        type: "table",
        column_settings: [{ is_wrapped: true }, null, { align: "center" }],
        rows: [
          [
            { type: "raw_text", text: "Account" },
            { type: "raw_text", text: "MRR" },
            { type: "raw_text", text: "Plan" },
          ],
          [
            { type: "raw_text", text: "Acme Corp" },
            { type: "raw_text", text: "$4,200" },
            {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    { type: "text", text: "Scale", style: { bold: true } },
                  ],
                },
              ],
            },
          ],
          [
            { type: "raw_text", text: "Northwind" },
            { type: "raw_text", text: "1,200" },
            { type: "raw_text", text: "Pro" },
          ],
        ],
      },
    ]);
    if (block?.kind !== "data_table") {
      throw new Error("Expected data table");
    }
    expect(block.table.align).toEqual(["left", "right", "center"]);
    expect(block.table.caption).toBeNull();
    expect(block.table.rowHeader).toBeNull();
    expect(block.table.rows.map((row) => row.map((cell) => cell.sort))).toEqual(
      [
        ["Account", "MRR", "Plan"],
        ["Acme Corp", 4200, "Scale"],
        ["Northwind", 1200, "Pro"],
      ]
    );
    expect(block.table.rows[1]?.[2]?.text).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: "Scale", style: { bold: true } }],
        },
      ],
    });
  });

  test("renders markdown blocks as headings and rich text", () => {
    expect(
      slackBlocks([
        {
          type: "markdown",
          text: "# Cycle 42 summary\n**12 issues** completed. See [docs](https://x.co)\n- one\n- `two`\n---\n```ts\nconst a = 1\n```",
        },
      ])
    ).toEqual([
      { kind: "heading", text: "Cycle 42 summary" },
      {
        kind: "rich",
        text: {
          blocks: [
            {
              _tag: "Section",
              inlines: [
                { _tag: "Text", text: "12 issues", style: { bold: true } },
                { _tag: "Text", text: " completed. See " },
                { _tag: "Link", url: "https://x.co", text: "docs" },
              ],
            },
            {
              _tag: "List",
              style: "bullet",
              indent: 0,
              items: [
                [{ _tag: "Text", text: "one" }],
                [{ _tag: "Text", text: "two", style: { code: true } }],
              ],
            },
          ],
        },
      },
      { kind: "divider" },
      {
        kind: "rich",
        text: {
          blocks: [
            {
              _tag: "Code",
              inlines: [{ _tag: "Text", text: "const a = 1" }],
              language: "ts",
            },
          ],
        },
      },
    ]);
  });

  test("decodes video, remote file and call blocks", () => {
    expect(
      slackBlocks([
        {
          type: "video",
          title: plain("Walkthrough"),
          video_url: "https://loom.com/embed/1",
          title_url: "https://loom.com/share/1",
          thumbnail_url: "https://img/thumb.png",
          alt_text: "Walkthrough video",
          author_name: "Priya Raman",
          description: plain("4 min"),
          provider_name: "Loom",
        },
        {
          type: "file",
          external_id: "close-checklist",
          source: "remote",
          file: {
            title: "October close checklist",
            filetype: "xlsx",
            pretty_type: "Google Sheets",
            external_url: "https://docs.google.com/x",
          },
        },
        {
          type: "call",
          call: {
            v1: {
              name: "Refund policy sync",
              join_url: "https://zoom.us/j/1",
              date_start: 1_792_922_400,
              active_participants: [
                { slack_id: "U0MAYA" },
                { external_id: "x" },
              ],
            },
          },
        },
      ])
    ).toEqual([
      {
        kind: "video",
        video: {
          title: "Walkthrough",
          url: "https://loom.com/share/1",
          thumbnailUrl: "https://img/thumb.png",
          alt: "Walkthrough video",
          caption: "Priya Raman · 4 min",
          provider: "Loom",
          providerIconUrl: null,
        },
      },
      {
        kind: "file",
        file: {
          id: "close-checklist",
          name: "October close checklist",
          fileType: "xlsx",
          detail: "Google Sheets",
          url: "https://docs.google.com/x",
        },
      },
      {
        kind: "call",
        call: {
          title: "Refund policy sync",
          joinUrl: "https://zoom.us/j/1",
          startedAt: new Date(1_792_922_400_000),
          endedAt: null,
          participants: 2,
          memberIds: ["U0MAYA"],
        },
      },
    ]);
  });

  test("returns nothing for a payload that is not a block list", () => {
    expect(slackBlocks({ blocks: "nope" })).toEqual([]);
  });
});
