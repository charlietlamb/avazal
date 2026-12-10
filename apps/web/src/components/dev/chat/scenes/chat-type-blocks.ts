const plain = (text: string) => ({ type: "plain_text", text, emoji: true });
const mrkdwn = (text: string) => ({ type: "mrkdwn", text });
const option = (text: string, value: string, url?: string) => ({
  text: plain(text),
  value,
  ...(url === undefined ? {} : { url }),
});
const raw = (text: string) => ({ type: "raw_text", text });

const ACCOUNTS: readonly (readonly [string, string, string, string])[] = [
  ["Acme Corp", "Scale", "1,904,220", "$4,200"],
  ["Northwind Ltd", "Pro", "812,005", "$1,200"],
  ["Harbor PM", "Scale", "640,118", "$1,592"],
  ["Meridian Freight", "Pro, annual with an overage cap", "402,771", "$890"],
  ["Lumen Labs", "Pro", "388,940", "$640"],
  ["Orbit Health", "Scale", "301,552", "$1,120"],
  ["Tidewater", "Pro", "254,310", "$480"],
  ["Copperline", "Starter", "198,004", "$190"],
  ["Fable Studio", "Pro", "176,215", "$410"],
  ["Granite AI", "Scale", "150,880", "$980"],
];

export type LogoUrl = (file: string) => string;

export const devLogo: LogoUrl = (file) => `/dev/logos/${file}`;
export const missingLogo: LogoUrl = (file) => `/dev/logos/missing-${file}`;

export const typeBlocks = (logo: LogoUrl) =>
  ({
    layout: [
      { type: "header", text: plain("Weekly revenue · 19–25 Oct") },
      {
        type: "section",
        text: mrkdwn(
          "Net revenue grew 8.4% week on week, led by Scale upgrades. Two refunds over $1k are waiting for approval."
        ),
        accessory: {
          type: "image",
          image_url: logo("autumn.svg"),
          alt_text: "Revenue chart",
        },
      },
      { type: "divider" },
      {
        type: "section",
        fields: [
          mrkdwn("*Net revenue*\n$84,210"),
          mrkdwn("*New MRR*\n+$6,940"),
          mrkdwn("*Churned*\n2 · $410"),
          mrkdwn("*Refunds pending*\n2 · $2,450"),
        ],
      },
      {
        type: "context",
        elements: [
          {
            type: "image",
            image_url: logo("autumn.svg"),
            alt_text: "Autumn",
          },
          {
            type: "image",
            image_url: logo("github-app.svg"),
            alt_text: "Stripe",
          },
          mrkdwn("Autumn · from Stripe · updated 08:00"),
        ],
      },
      {
        type: "actions",
        block_id: "weekly",
        elements: [
          {
            type: "button",
            text: plain("Review refunds"),
            style: "primary",
            action_id: "review",
            value: "refunds",
          },
          {
            type: "button",
            text: plain("Open dashboard"),
            url: "https://app.useautumn.com",
          },
        ],
      },
    ],
    accessories: [
      {
        type: "section",
        block_id: "bil212",
        text: mrkdwn(
          "*<https://linear.app/autumn/issue/BIL-212|BIL-212 Hide proration for annual plans>*\nAssigned to you · High priority · Due Fri"
        ),
        accessory: {
          type: "button",
          text: plain("Start work"),
          action_id: "start",
          value: "BIL-212",
        },
      },
      {
        type: "section",
        block_id: "bil198",
        text: mrkdwn(
          "*<https://linear.app/autumn/issue/BIL-198|BIL-198 Usage alerts at 80% and 95%>*\nIn review · Daniel Ortiz"
        ),
        accessory: {
          type: "overflow",
          action_id: "issue_more",
          options: [
            option("Assign to me", "assign"),
            option("Open in Linear", "open", "https://linear.app"),
          ],
        },
      },
    ],
    mixed: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [
              { type: "text", text: "Heads up:", style: { bold: true } },
              { type: "text", text: " the October close starts Monday." },
            ],
          },
        ],
      },
      {
        type: "section",
        text: mrkdwn(
          "Finance needs every open refund approved by Friday so the books balance."
        ),
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: plain("Acknowledge"),
            action_id: "ack",
          },
        ],
      },
    ],
    image: [
      {
        type: "image",
        title: plain("MRR, last 12 weeks"),
        image_url: logo("autumn.svg"),
        alt_text: "MRR, last 12 weeks",
      },
      {
        type: "image",
        image_url: "/og.png",
        alt_text: "Avazal",
        image_width: 2400,
        image_height: 1260,
      },
    ],
    table: [
      { type: "section", text: mrkdwn("Top accounts by usage this week:") },
      {
        type: "table",
        column_settings: [{}, { is_wrapped: true }],
        rows: [
          [raw("Account"), raw("Plan"), raw("Credits used"), raw("MRR")],
          ...ACCOUNTS.map((row) => row.map(raw)),
        ],
      },
    ],
    markdown: [
      {
        type: "markdown",
        text: "# Cycle 42 summary\n**12 issues** completed, 3 in review. Highlights:\n- Proration hidden for annual plans [BIL-212](https://linear.app/autumn/issue/BIL-212)\n- Usage alerts at 80% and 95% [BIL-198](https://linear.app/autumn/issue/BIL-198)",
      },
    ],
    video: [
      {
        type: "video",
        title: plain("Walkthrough: new refund approvals"),
        title_url: "https://www.loom.com/share/refunds",
        video_url: "https://www.loom.com/embed/refunds",
        thumbnail_url: logo("autumn.svg"),
        alt_text: "Walkthrough: new refund approvals",
        author_name: "Priya Raman",
        description: plain("4 min"),
        provider_name: "Loom",
      },
    ],
    file: [
      {
        type: "file",
        external_id: "october-close",
        source: "remote",
        file: {
          id: "F0REMOTECLOSE",
          title: "October close checklist",
          filetype: "xlsx",
          pretty_type: "Google Sheets · Shared drive",
          external_url: "https://docs.google.com/spreadsheets/d/close",
        },
      },
    ],
    call: [
      {
        type: "call",
        call_id: "R0CALL",
        call: {
          v1: {
            name: "Refund policy sync",
            join_url: "https://zoom.us/j/1234567890",
            date_start: 1_792_317_000,
            active_participants: [
              { slack_id: "U0MAYA" },
              { slack_id: "U0DANIEL" },
              { slack_id: "U0PRIYA" },
            ],
          },
        },
      },
    ],
    endedCall: [
      {
        type: "call",
        call_id: "R0CALLENDED",
        call: {
          v1: {
            name: "Design review",
            date_start: 1_792_310_000,
            date_end: 1_792_311_920,
            all_participants: [
              { slack_id: "U0MAYA" },
              { slack_id: "U0DANIEL" },
              { slack_id: "U0PRIYA" },
              { slack_id: "U0SARAH" },
            ],
          },
        },
      },
    ],
    unknown: [{ type: "task_card", title: "Close the books" }],
    buttons: [
      {
        type: "header",
        text: plain("Refund request · Northwind Ltd · $1,200.00"),
      },
      {
        type: "actions",
        block_id: "refund",
        elements: [
          {
            type: "button",
            text: plain("Approve refund"),
            style: "primary",
            action_id: "approve",
            value: "refund",
          },
          {
            type: "button",
            text: plain("Deny"),
            style: "danger",
            action_id: "deny",
            value: "refund",
            confirm: {
              title: plain("Deny this refund?"),
              text: plain(
                "Northwind Ltd gets an email that the refund was declined."
              ),
              confirm: plain("Deny"),
              deny: plain("Cancel"),
              style: "danger",
            },
          },
          {
            type: "button",
            text: plain("Ask for details"),
            action_id: "details",
          },
          {
            type: "button",
            text: plain("View invoice"),
            url: "https://dashboard.stripe.com/invoices",
          },
          {
            type: "overflow",
            action_id: "refund_more",
            options: [
              option("Partial refund…", "partial"),
              option("Escalate to finance", "escalate"),
              option(
                "Open in Stripe",
                "stripe",
                "https://dashboard.stripe.com"
              ),
            ],
          },
        ],
      },
    ],
    selects: [
      {
        type: "section",
        text: mrkdwn(
          "New issue from <#C0CUSTOMERS>: Invoice PDF shows the wrong tax rate"
        ),
      },
      {
        type: "actions",
        block_id: "triage",
        elements: [
          {
            type: "static_select",
            action_id: "priority",
            placeholder: plain("Priority"),
            options: [option("Urgent", "urgent"), option("High", "high")],
          },
          {
            type: "users_select",
            action_id: "assignee",
            initial_user: "U0MAYA",
          },
          {
            type: "conversations_select",
            action_id: "channel",
            initial_conversation: "C0ENG",
          },
          { type: "datepicker", action_id: "due", initial_date: "2026-10-30" },
          { type: "timepicker", action_id: "at", initial_time: "17:00" },
        ],
      },
      {
        type: "section",
        block_id: "labels",
        text: mrkdwn("Labels"),
        accessory: {
          type: "multi_static_select",
          action_id: "labels",
          placeholder: plain("Add labels"),
          options: [option("Billing", "billing"), option("Tax", "tax")],
          initial_options: [option("Billing", "billing"), option("Tax", "tax")],
        },
      },
    ],
    choices: [
      { type: "header", text: plain("Month-end checklist") },
      {
        type: "actions",
        block_id: "checklist",
        elements: [
          {
            type: "checkboxes",
            action_id: "checklist",
            options: [
              option("Reconcile Stripe payouts", "payouts"),
              option("Approve open refunds", "refunds"),
              option("Export the revenue report", "export"),
            ],
            initial_options: [
              option("Reconcile Stripe payouts", "payouts"),
              option("Approve open refunds", "refunds"),
            ],
          },
        ],
      },
      {
        type: "input",
        block_id: "close",
        label: plain("Close as"),
        element: {
          type: "radio_buttons",
          action_id: "close_as",
          options: [option("Final", "final"), option("Draft", "draft")],
          initial_option: option("Final", "final"),
        },
      },
    ],
    inputs: [
      { type: "header", text: plain("Expense request") },
      {
        type: "input",
        label: plain("What was it for?"),
        element: {
          type: "plain_text_input",
          action_id: "what",
          initial_value: "Customer dinner, Northwind renewal",
        },
      },
      {
        type: "input",
        label: plain("Amount"),
        element: {
          type: "number_input",
          is_decimal_allowed: true,
          action_id: "amount",
          initial_value: "184.2",
        },
      },
      {
        type: "input",
        label: plain("Date"),
        element: {
          type: "datepicker",
          action_id: "date",
          initial_date: "2026-10-23",
        },
      },
      {
        type: "input",
        label: plain("Notes"),
        optional: true,
        element: {
          type: "plain_text_input",
          action_id: "notes",
          multiline: true,
          placeholder: plain("Anything finance should know"),
        },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: plain("Submit"),
            style: "primary",
            action_id: "submit",
          },
        ],
      },
    ],
    pending: [
      { type: "header", text: plain("Deploy approval · billing-api v2.14") },
      {
        type: "actions",
        block_id: "deploy",
        elements: [
          {
            type: "button",
            text: plain("Approve deploy"),
            style: "primary",
            action_id: "preview_pending",
            value: "deploy",
          },
          {
            type: "button",
            text: plain("Reject"),
            style: "danger",
            action_id: "deny",
            value: "deploy",
            confirm: {
              title: plain("Reject this deploy?"),
              text: plain(
                "billing-api v2.14 will stay on staging. Sarah Kim gets a notification."
              ),
              confirm: plain("Reject"),
              deny: plain("Cancel"),
              style: "danger",
            },
          },
        ],
      },
    ],
    failing: [
      {
        type: "header",
        text: plain("Overage on Acme Corp · 95% of credits used"),
      },
      {
        type: "actions",
        block_id: "limit",
        elements: [
          {
            type: "button",
            text: plain("Raise limit"),
            style: "primary",
            action_id: "preview_fail",
            value: "limit",
          },
          { type: "button", text: plain("Keep limit"), action_id: "keep" },
        ],
      },
    ],
    sentry: SENTRY_ISSUE_BLOCKS,
    sazabi: SAZABI_ISSUE_BLOCKS,
    release: RELEASE_BLOCKS,
  }) as const;

const RELEASE_BLOCKS = [
  { type: "divider" },
  { type: "context", elements: [mrkdwn("Release #6250 · `a135570f`")] },
  {
    type: "section",
    text: mrkdwn("*3/3 services confirmed*\nserver, workers, cron"),
  },
  {
    type: "actions",
    elements: [
      {
        type: "button",
        text: plain("Open dashboard"),
        action_id: "dashboard",
        url: "https://example.com/dashboard",
      },
      {
        type: "button",
        text: plain("View PR"),
        action_id: "pr",
        url: "https://github.com/autumn/autumn/pull/6250",
      },
    ],
  },
  { type: "context", elements: [mrkdwn("Finished")] },
];

const SAZABI_ISSUE_BLOCKS = [
  {
    type: "section",
    text: mrkdwn(
      "*Reopened: server billing.attach: attach fails because the plan's Stripe product is inactive*"
    ),
  },
  {
    type: "section",
    fields: [
      mrkdwn("*Severity*\nMedium"),
      mrkdwn("*Type*\nReliability"),
      mrkdwn("*Status*\nOpen"),
      mrkdwn("*Component*\nserver"),
    ],
  },
  {
    type: "context",
    elements: [mrkdwn("Reopened by Sazabi after it was resolved")],
  },
  {
    type: "section",
    text: mrkdwn(
      "One live-org customer hit 17 failed billing.attach calls on 5 November. The product's likely archived in their Stripe account; reactivating it should unblock attaches."
    ),
  },
  {
    type: "actions",
    elements: [
      {
        type: "button",
        text: plain("View in Sazabi"),
        action_id: "view",
        url: "https://sazabi.com/issues/123",
        style: "primary",
      },
      { type: "button", text: plain("Copy Prompt"), action_id: "copy_prompt" },
      { type: "button", text: plain("Mute"), action_id: "mute" },
      {
        type: "button",
        text: plain("Resolve"),
        action_id: "resolve",
        style: "danger",
      },
    ],
  },
  {
    type: "context",
    elements: [mrkdwn("*Organization:* Autumn  |  *Project:* Autumn")],
  },
];

const SENTRY = "https://useautumn.sentry.io";
const SENTRY_BLOCK_ID = '{"issue":6941022,"rule":182}';

const SENTRY_ISSUE_BLOCKS = [
  {
    type: "section",
    text: mrkdwn(`:red_circle: <${SENTRY}/issues/6941022/|*Error*>`),
  },
  {
    type: "context",
    elements: [mrkdwn("generateV1Error(stripe.esm:Error)")],
  },
  {
    type: "section",
    text: mrkdwn(
      "```In order to use Checkout, you must set an account or business name at https://dashboard.stripe.com/account.```"
    ),
  },
  {
    type: "section",
    block_id: SENTRY_BLOCK_ID,
    text: mrkdwn(
      "env: `live`  operation: `POST /v1/billing.attach`  org_slug: `gradpanda`  service: `server`"
    ),
  },
  {
    type: "context",
    elements: [
      mrkdwn(
        "Events: *633*   Users Affected: *67*   State: *Ongoing*   First Seen: *2026-10-01*"
      ),
    ],
  },
  {
    type: "actions",
    block_id: SENTRY_BLOCK_ID,
    elements: [
      {
        type: "button",
        text: plain("Resolve"),
        action_id: "resolve_dialog",
        value: "resolve_dialog",
      },
      {
        type: "button",
        text: plain("Archive"),
        action_id: "archive_dialog",
        value: "archive_dialog",
      },
      {
        type: "external_select",
        placeholder: plain("Select Assignee..."),
        action_id: "assign",
      },
      {
        type: "button",
        text: plain("Fix with Seer"),
        action_id: "seer_autofix_start",
        value: "autofix_start",
        style: "primary",
      },
    ],
  },
  {
    type: "section",
    text: mrkdwn(
      "notes: :rotating_light: spreading: hit more than 3 unique Sentry users in the last hour"
    ),
  },
  {
    type: "context",
    elements: [
      mrkdwn(
        `Project: <${SENTRY}/projects/autumn-server/|autumn-server>    Alert: <${SENTRY}/alerts/rules/autumn-server/182/details/|Bug spreading>    Short ID: AUTUMN-SERVER-H0`
      ),
    ],
  },
];

export const APP_UNFURL_BLOCKS = [
  {
    type: "header",
    text: plain("BIL-221 Invoice PDF shows the wrong tax rate"),
  },
  {
    type: "section",
    fields: [
      mrkdwn("*Status*\nTodo"),
      mrkdwn("*Priority*\nUrgent"),
      mrkdwn("*Assignee*\nUnassigned"),
    ],
  },
  {
    type: "actions",
    elements: [
      { type: "button", text: plain("Assign to me"), action_id: "assign" },
      { type: "button", text: plain("Change status"), action_id: "status" },
    ],
  },
];

export const CLAUDE_DOC_URL = "https://claude.ai/share/example-spec";
export const CLAUDE_DOC_TITLE = "Monetary spend limits: short PRD for billing";
export const CLAUDE_UNFURL_BLOCKS = [
  {
    type: "card",
    icon: { image_url: "/agents/claude.png", alt_text: "" },
    title: mrkdwn(`<${CLAUDE_DOC_URL}|${CLAUDE_DOC_TITLE}>`),
    subtitle: mrkdwn("<https://claude.ai/|Doc in Claude>"),
    actions: [
      {
        type: "button",
        text: plain("Open in Claude"),
        action_id: "open",
        url: CLAUDE_DOC_URL,
        style: "primary",
      },
      {
        type: "overflow",
        action_id: "more",
        options: [
          {
            text: plain("Visit Claude"),
            value: "visit",
            url: "https://claude.ai/",
          },
        ],
      },
    ],
  },
];
