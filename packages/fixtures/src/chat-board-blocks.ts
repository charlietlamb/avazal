import { BILLING_APP, COMPANY } from "./story";

export const FIXTURE_FILE = "channel-history.json";

export const APP_BLOCKS = {
  refundRequest: {
    ts: "1792885327.955013",
    username: BILLING_APP,
    text: "Refund request: Northwind Ltd, $1,200.00",
    blocks: [
      {
        type: "header",
        block_id: "sample_block_042",
        text: { type: "plain_text", text: "Refund request", emoji: true },
      },
      {
        type: "section",
        block_id: "sample_block_043",
        fields: [
          {
            type: "mrkdwn",
            text: "*Customer*\nNorthwind Ltd",
            verbatim: false,
          },
          { type: "mrkdwn", text: "*Amount*\n$1,200.00", verbatim: false },
          {
            type: "mrkdwn",
            text: "*Invoice*\n<https://example.com/inv/2041|INV-2041>",
            verbatim: false,
          },
          {
            type: "mrkdwn",
            text: "*Requested by*\nPriya Raman",
            verbatim: false,
          },
        ],
      },
      {
        type: "section",
        block_id: "sample_block_044",
        text: {
          type: "mrkdwn",
          text: "&gt; Double charged on the October invoice after the plan change on the 3rd.",
          verbatim: false,
        },
      },
      {
        type: "actions",
        block_id: "refund",
        elements: [
          {
            type: "button",
            action_id: "approve",
            text: { type: "plain_text", text: "Approve refund", emoji: true },
            style: "primary",
            value: "refund",
          },
          {
            type: "button",
            action_id: "deny",
            text: { type: "plain_text", text: "Deny", emoji: true },
            style: "danger",
            value: "refund",
          },
          {
            type: "overflow",
            action_id: "overflow",
            options: [
              {
                text: {
                  type: "plain_text",
                  text: `View in ${COMPANY.name}`,
                  emoji: true,
                },
                value: "view",
              },
              {
                text: { type: "plain_text", text: "Snooze 1 day", emoji: true },
                value: "snooze",
              },
              {
                text: { type: "plain_text", text: "Assign to me", emoji: true },
                value: "assign",
              },
            ],
          },
        ],
      },
      {
        type: "context",
        block_id: "sample_block_045",
        elements: [
          {
            type: "mrkdwn",
            text: `${COMPANY.name} \u00b7 billing approvals \u00b7 expires in 48h`,
            verbatim: false,
          },
        ],
      },
    ],
  },
  planChange: {
    ts: "1792885328.181014",
    username: BILLING_APP,
    text: "Plan change approval: Harbor, Pro to Scale with 20% off",
    blocks: [
      {
        type: "section",
        block_id: "sample_block_040",
        text: {
          type: "mrkdwn",
          text: "*Harbor* wants to move from *Pro* to *Scale* with a *20% discount* for 12 months.",
          verbatim: false,
        },
      },
      {
        type: "section",
        block_id: "sample_block_041",
        fields: [
          { type: "mrkdwn", text: "*Current MRR*\n$490", verbatim: false },
          { type: "mrkdwn", text: "*New MRR*\n$1,592", verbatim: false },
          { type: "mrkdwn", text: "*Seats*\n34", verbatim: false },
          { type: "mrkdwn", text: "*Owner*\nDaniel Ortiz", verbatim: false },
        ],
      },
      {
        type: "actions",
        block_id: "plan",
        elements: [
          {
            type: "button",
            action_id: "approve",
            text: { type: "plain_text", text: "Approve", emoji: true },
            style: "primary",
            value: "plan",
          },
          {
            type: "button",
            action_id: "edit_discount",
            text: { type: "plain_text", text: "Edit discount", emoji: true },
            value: "plan",
          },
          {
            type: "button",
            action_id: "deny",
            text: { type: "plain_text", text: "Deny", emoji: true },
            style: "danger",
            value: "plan",
          },
        ],
      },
    ],
  },
  usageLimit: {
    ts: "1792885328.336015",
    username: BILLING_APP,
    text: "Usage limit: Acme at 95% of API credits",
    blocks: [
      {
        type: "section",
        block_id: "sample_block_038",
        text: {
          type: "mrkdwn",
          text: ":warning: *Acme Corp* has used *95%* of its monthly API credits (1.9M of 2M).",
          verbatim: false,
        },
      },
      {
        type: "actions",
        block_id: "limit",
        elements: [
          {
            type: "static_select",
            action_id: "limit_select",
            placeholder: {
              type: "plain_text",
              text: "Raise limit to\u2026",
              emoji: true,
            },
            options: [
              {
                text: { type: "plain_text", text: "2.5M credits", emoji: true },
                value: "2.5M",
              },
              {
                text: { type: "plain_text", text: "3M credits", emoji: true },
                value: "3M",
              },
              {
                text: { type: "plain_text", text: "5M credits", emoji: true },
                value: "5M",
              },
            ],
          },
          {
            type: "button",
            action_id: "approve",
            text: { type: "plain_text", text: "Keep limit", emoji: true },
            value: "limit",
          },
        ],
      },
      {
        type: "context",
        block_id: "sample_block_039",
        elements: [
          {
            type: "mrkdwn",
            text: "Overage billed at $0.40 per 1k credits if raised",
            verbatim: false,
          },
        ],
      },
    ],
  },
  supportDraft: {
    ts: "1792885328.574016",
    username: BILLING_APP,
    text: "Support agent drafted a reply to <mailto:sarah@example.com|sarah@example.com>",
    blocks: [
      {
        type: "section",
        block_id: "sample_block_035",
        text: {
          type: "mrkdwn",
          text: "*Support agent* drafted a reply to *sarah@example.com* about _Invoice question for October_",
          verbatim: false,
        },
      },
      {
        type: "section",
        block_id: "sample_block_036",
        text: {
          type: "mrkdwn",
          text: "&gt; Hi Sarah, thanks for flagging this. The October invoice included a prorated charge for the Scale upgrade on the 14th. I've attached a breakdown, and the next invoice will be back to the normal amount.",
          verbatim: false,
        },
      },
      {
        type: "actions",
        block_id: "draft",
        elements: [
          {
            type: "button",
            action_id: "approve",
            text: { type: "plain_text", text: "Send reply", emoji: true },
            style: "primary",
            value: "draft",
          },
          {
            type: "button",
            action_id: "edit_draft",
            text: { type: "plain_text", text: "Edit", emoji: true },
            value: "draft",
          },
          {
            type: "button",
            action_id: "deny",
            text: { type: "plain_text", text: "Discard", emoji: true },
            style: "danger",
            value: "draft",
          },
        ],
      },
      {
        type: "context",
        block_id: "sample_block_037",
        elements: [
          {
            type: "mrkdwn",
            text: "Drafted from 4 messages in the thread \u00b7 confidence high",
            verbatim: false,
          },
        ],
      },
    ],
  },
  deployApproval: {
    ts: "1792885328.867017",
    username: BILLING_APP,
    text: "Deploy approval: billing-api v2.14 to production",
    blocks: [
      {
        type: "section",
        block_id: "sample_block_033",
        text: {
          type: "mrkdwn",
          text: "*Deploy approval* \u00b7 `billing-api` *v2.14* \u2192 production",
          verbatim: false,
        },
      },
      {
        type: "section",
        block_id: "sample_block_034",
        fields: [
          {
            type: "mrkdwn",
            text: "*Changes*\n12 commits \u00b7 3 migrations",
            verbatim: false,
          },
          {
            type: "mrkdwn",
            text: "*Requested by*\nSarah Kim",
            verbatim: false,
          },
        ],
      },
      {
        type: "actions",
        block_id: "deploy",
        elements: [
          {
            type: "button",
            action_id: "approve",
            text: { type: "plain_text", text: "Approve deploy", emoji: true },
            style: "primary",
            value: "deploy",
          },
          {
            type: "button",
            action_id: "deny",
            text: { type: "plain_text", text: "Reject", emoji: true },
            style: "danger",
            value: "deploy",
          },
          {
            type: "button",
            action_id: "link",
            text: { type: "plain_text", text: "View diff", emoji: true },
            url: "https://example.com/compare/v2.13...v2.14",
          },
        ],
      },
    ],
  },
  sazabiResolved: {
    ts: "1792885338.650018",
    username: "Lookout",
    text: "Resolved: sample catalog export",
    blocks: [
      {
        type: "section",
        block_id: "sample_block_032",
        text: {
          type: "mrkdwn",
          text: "*Resolved: sample catalog export skipped empty rows*",
          verbatim: false,
        },
      },
      {
        type: "context",
        block_id: "zwefy",
        elements: [
          {
            type: "mrkdwn",
            text: "Resolved by Lookout \u00b7 fix deployed",
            verbatim: false,
          },
        ],
      },
    ],
  },
} as const;
