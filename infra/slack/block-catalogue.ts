export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json };

export interface JsonObject {
  [key: string]: Json;
}

export interface CatalogueEntry {
  attachments?: JsonObject[];
  blocks?: JsonObject[];
  name: string;
  persona?: JsonObject;
  replyTo?: string;
  text: string;
}

const mrkdwn = (text: string): JsonObject => ({ type: "mrkdwn", text });
const plain = (text: string): JsonObject => ({
  type: "plain_text",
  text,
  emoji: true,
});
const option = (text: string, value: string): JsonObject => ({
  text: plain(text),
  value,
});
const button = (
  text: string,
  actionId: string,
  extra: JsonObject = {}
): JsonObject => ({
  type: "button",
  text: plain(text),
  action_id: actionId,
  value: actionId,
  ...extra,
});
const image =
  "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200";
const avatar =
  "https://api.slack.com/img/blocks/bkb_template_images/profile_1.png";

export const catalogue: CatalogueEntry[] = [
  {
    name: "sazabi-replica",
    text: "Issue: server RevenueCat sync: one-off plans can't be created in RevenueCat",
    persona: { username: "Sazabi", icon_emoji: ":rotating_light:" },
    blocks: [
      {
        type: "section",
        text: mrkdwn(
          "*Issue: server RevenueCat sync: one-off plans can't be created in RevenueCat*"
        ),
      },
      {
        type: "section",
        fields: [
          mrkdwn("*Severity*\nMedium"),
          mrkdwn("*Status*\nOpen"),
          mrkdwn("*Component*\nserver"),
        ],
      },
      {
        type: "section",
        text: mrkdwn(
          "Live org viryl's one-off packs weren't created on either RevenueCat app on 23 Oct; all 16 creates got 400 'onetime' was unexpected. Dropping onetime: {} from the create body should fix it."
        ),
      },
      {
        type: "actions",
        elements: [
          button("View in Sazabi", "view", {
            url: "https://example.com/issues/123",
            style: "primary",
          }),
          button("Fix", "fix", { style: "primary" }),
          button("Copy Prompt", "copy_prompt"),
          button("Mute", "mute"),
          button("Resolve", "resolve", { style: "danger" }),
          button("Assign to me", "assign"),
          button("Create Linear issue", "linear"),
        ],
      },
      {
        type: "context",
        elements: [mrkdwn("*Organization:* Autumn  |  *Project:* Autumn")],
      },
    ],
  },
  {
    name: "layout-blocks",
    text: "Layout blocks",
    blocks: [
      { type: "header", text: plain("Header block") },
      {
        type: "section",
        text: mrkdwn(
          "Section with *bold*, _italic_, ~strike~, `code`, <https://useautumn.com|a link>, <!here>, <#C0CBZASTGE8>, <!date^1792857600^{date_short} at {time}|fallback date> and :autumn:"
        ),
        accessory: button("Accessory", "accessory"),
      },
      { type: "divider" },
      {
        type: "section",
        fields: [mrkdwn("*One*\n1"), mrkdwn("*Two*\n2"), mrkdwn("*Three*\n3")],
        accessory: {
          type: "image",
          image_url: avatar,
          alt_text: "avatar",
        },
      },
      {
        type: "section",
        text: mrkdwn("Section with an overflow accessory"),
        accessory: {
          type: "overflow",
          action_id: "overflow",
          options: [option("First", "1"), option("Second", "2")],
        },
      },
      {
        type: "image",
        title: plain("Image block title"),
        image_url: image,
        alt_text: "chart",
      },
      {
        type: "context",
        elements: [
          { type: "image", image_url: avatar, alt_text: "avatar" },
          mrkdwn("Context with an image and *mrkdwn*"),
          plain("and plain text"),
        ],
      },
    ],
  },
  {
    name: "rich-text",
    text: "Rich text block",
    blocks: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [
              { type: "text", text: "Bold ", style: { bold: true } },
              { type: "text", text: "italic ", style: { italic: true } },
              { type: "text", text: "strike ", style: { strike: true } },
              { type: "text", text: "code ", style: { code: true } },
              { type: "link", url: "https://useautumn.com", text: "link" },
              { type: "text", text: " " },
              { type: "emoji", name: "autumn" },
              { type: "text", text: " " },
              { type: "broadcast", range: "here" },
            ],
          },
          {
            type: "rich_text_list",
            style: "bullet",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "List item one" }],
              },
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "List item two" }],
              },
            ],
          },
          {
            type: "rich_text_quote",
            elements: [{ type: "text", text: "A quoted line" }],
          },
          {
            type: "rich_text_preformatted",
            elements: [
              { type: "text", text: "bun run export --tenant harbor" },
            ],
          },
        ],
      },
    ],
  },
  {
    name: "markdown-block",
    text: "Markdown block",
    blocks: [
      {
        type: "markdown",
        text: "## Markdown block\n\n**Bold**, *italic*, `code`, [link](https://useautumn.com)\n\n- one\n- two\n\n| Plan | MRR |\n|---|---|\n| Pro | $490 |",
      },
    ],
  },
  {
    name: "table-block",
    text: "Table block",
    blocks: [
      {
        type: "table",
        column_settings: [{ is_wrapped: true }, { align: "right" }],
        rows: [
          [
            { type: "raw_text", text: "Customer" },
            { type: "raw_text", text: "MRR" },
          ],
          [
            { type: "raw_text", text: "Northwind" },
            { type: "raw_text", text: "$1,592" },
          ],
          [
            { type: "raw_text", text: "Harbor" },
            { type: "raw_text", text: "$490" },
          ],
        ],
      },
    ],
  },
  {
    name: "interactive-elements",
    text: "Interactive elements",
    blocks: [
      {
        type: "actions",
        elements: [
          {
            type: "static_select",
            action_id: "static",
            placeholder: plain("Static select"),
            options: [option("One", "1"), option("Two", "2")],
          },
          {
            type: "multi_static_select",
            action_id: "multi",
            placeholder: plain("Multi select"),
            options: [option("One", "1"), option("Two", "2")],
          },
          {
            type: "users_select",
            action_id: "users",
            placeholder: plain("Pick a person"),
          },
          {
            type: "conversations_select",
            action_id: "conversations",
            placeholder: plain("Pick a conversation"),
          },
        ],
      },
      {
        type: "actions",
        elements: [
          { type: "datepicker", action_id: "date", initial_date: "2026-10-26" },
          { type: "timepicker", action_id: "time", initial_time: "09:00" },
          {
            type: "datetimepicker",
            action_id: "datetime",
            initial_date_time: 1_792_857_600,
          },
        ],
      },
      {
        type: "actions",
        elements: [
          {
            type: "checkboxes",
            action_id: "checks",
            options: [
              option("Notify customer", "notify"),
              option("Refund tax", "tax"),
            ],
          },
          {
            type: "radio_buttons",
            action_id: "radio",
            options: [
              option("Full refund", "full"),
              option("Partial", "partial"),
            ],
          },
        ],
      },
      {
        type: "actions",
        elements: [
          button("With confirm", "confirm", {
            style: "danger",
            confirm: {
              title: plain("Deny this refund?"),
              text: mrkdwn("Northwind will be told the refund was denied."),
              confirm: plain("Deny"),
              deny: plain("Cancel"),
              style: "danger",
            },
          }),
        ],
      },
    ],
  },
  {
    name: "card-block",
    text: "Card block",
    blocks: [
      {
        type: "card",
        hero_image: { type: "image", image_url: image, alt_text: "hero" },
        title: mrkdwn("*Northwind renewal*"),
        subtitle: plain("Scale · 34 seats"),
        body: mrkdwn("Renewal on 1 Nov with a 20% discount for 12 months."),
        subtext: plain("Owner: Daniel Ortiz"),
        actions: {
          type: "actions",
          elements: [
            button("Decline", "decline", { style: "danger" }),
            button("Approve", "approve_card", { style: "primary" }),
          ],
        },
      },
    ],
  },
  {
    name: "carousel-block",
    text: "Carousel block",
    blocks: [
      {
        type: "carousel",
        elements: ["Northwind", "Harbor", "Acme"].map((customer) => ({
          type: "card",
          title: mrkdwn(`*${customer}*`),
          body: mrkdwn("Renewal due this week"),
          actions: {
            type: "actions",
            elements: [button("Open", `open_${customer.toLowerCase()}`)],
          },
        })),
      },
    ],
  },
  {
    name: "container-block",
    text: "Container block",
    blocks: [
      {
        type: "container",
        title: plain("Container block"),
        subtitle: mrkdwn("Collapsible group of child blocks"),
        is_collapsible: true,
        child_blocks: [
          { type: "section", text: mrkdwn("Child section inside a container") },
          { type: "divider" },
          {
            type: "context",
            elements: [mrkdwn("Child context line")],
          },
        ],
      },
    ],
  },
  {
    name: "context-actions-block",
    text: "Context actions block",
    blocks: [
      { type: "section", text: mrkdwn("An agent answer that wants feedback.") },
      {
        type: "context_actions",
        elements: [
          {
            type: "feedback_buttons",
            action_id: "feedback",
            positive_button: { text: plain("Good"), value: "good" },
            negative_button: { text: plain("Bad"), value: "bad" },
          },
          {
            type: "icon_button",
            action_id: "trash",
            icon: "trash",
            text: plain("Delete"),
            value: "delete",
          },
        ],
      },
    ],
  },
  {
    name: "data-table-block",
    text: "Data table block",
    blocks: [
      {
        type: "data_table",
        caption: "Accounts over 90% of credits",
        page_size: 3,
        rows: [
          [
            { type: "raw_text", text: "Customer" },
            { type: "raw_text", text: "Usage" },
            { type: "raw_text", text: "Action" },
          ],
          ...[
            ["Acme", 95],
            ["Northwind", 92],
            ["Harbor", 91],
            ["Globex", 90],
          ].map(([customer, usage]): JsonObject[] => [
            { type: "raw_text", text: String(customer) },
            { type: "raw_number", value: Number(usage), text: `${usage}%` },
            {
              type: "action_cell",
              element: button(
                "Raise",
                `raise_${String(customer).toLowerCase()}`
              ),
            },
          ]),
        ],
      },
    ],
  },
  {
    name: "data-visualization-block",
    text: "Data visualization block",
    blocks: [
      {
        type: "data_visualization",
        title: "MRR by plan",
        chart: {
          type: "bar",
          series: [
            {
              name: "MRR",
              data: [
                { label: "Free", value: 0 },
                { label: "Pro", value: 4900 },
                { label: "Scale", value: 15_920 },
              ],
            },
          ],
          axis_config: {
            categories: ["Free", "Pro", "Scale"],
            x_label: "Plan",
            y_label: "USD",
          },
        },
      },
    ],
  },
  {
    name: "plan-block",
    text: "Plan block",
    blocks: [
      {
        type: "plan",
        title: "Fix RevenueCat one-off sync",
        tasks: [
          { task_id: "1", title: "Reproduce the 400", status: "complete" },
          {
            task_id: "2",
            title: "Drop onetime from create body",
            status: "in_progress",
          },
          { task_id: "3", title: "Backfill 16 packs", status: "error" },
        ],
      },
    ],
  },
  {
    name: "task-card-block",
    text: "Task card block",
    blocks: [
      {
        type: "task_card",
        task_id: "backfill",
        title: "Backfill 16 one-off packs",
        status: "in_progress",
        sources: [
          { type: "url", url: "https://example.com/runbook", text: "Runbook" },
        ],
      },
    ],
  },
  {
    name: "header-levels-and-visibility",
    text: "Header levels and per-user buttons",
    blocks: [
      { type: "header", text: plain("H2 header"), level: 2 },
      {
        type: "actions",
        elements: [
          button("Only visible to Jim Bob", "jim_only", {
            visible_to_user_ids: ["U0CBXXXXXXX"],
          }),
          button("Everyone", "everyone"),
        ],
      },
    ],
  },
  {
    name: "alert-in-message",
    text: "Alert block (modal only, expect rejection)",
    blocks: [
      { type: "alert", text: plain("Alerts are modal-only"), level: "warning" },
    ],
  },
  {
    name: "legacy-attachment",
    text: "",
    persona: { username: "Sentry", icon_emoji: ":warning:" },
    attachments: [
      {
        color: "#E03E2F",
        pretext: "New issue in billing-api",
        author_name: "billing-api · production",
        author_icon: avatar,
        title:
          "TypeError: Cannot read properties of undefined (reading 'plan')",
        title_link: "https://example.com/sentry/123",
        text: "at resolvePlan (src/plans.ts:41)",
        fields: [
          { title: "Events", value: "214", short: true },
          { title: "Users", value: "38", short: true },
        ],
        footer: "Sentry",
        footer_icon: avatar,
        ts: 1_792_857_600,
        mrkdwn_in: ["text", "pretext"],
      },
    ],
  },
  {
    name: "attachment-with-blocks",
    text: "Attachment wrapping blocks",
    attachments: [
      {
        color: "#2EB67D",
        blocks: [
          {
            type: "section",
            text: mrkdwn("*Deploy finished* · billing-api v2.14"),
          },
          {
            type: "context",
            elements: [mrkdwn("3m 12s · 12 commits")],
          },
        ],
      },
    ],
  },
  {
    name: "thread-reply",
    text: "Bot reply in a thread with a button",
    replyTo: "sazabi-replica",
    blocks: [
      {
        type: "section",
        text: mrkdwn(
          "I opened a fix PR for this: <https://github.com/example/pr/1|#1>"
        ),
        accessory: button("Review", "review", {
          url: "https://github.com/example/pr/1",
        }),
      },
    ],
  },
];
