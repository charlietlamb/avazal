import { mkdir } from "node:fs/promises";
import { catalogue, type Json } from "./block-catalogue";
import { assertSandboxTeam } from "./sandbox-team";

interface Block {
  [key: string]: Json;
}

interface SlackResponse {
  channel?: string;
  error?: string;
  messages?: { ts?: string; reply_count?: number; blocks?: Block[] }[];
  ok: boolean;
  response_metadata?: { messages?: string[] };
  team_id?: string;
  ts?: string;
  url?: string;
}

interface ActionUser {
  id: string;
}

interface BlockAction {
  action_id: string;
  selected_option?: { value: string; text: { text: string } };
  value?: string;
}

interface BlockActionsPayload {
  actions: BlockAction[];
  channel: { id: string };
  message: { ts: string; blocks: Block[] };
  response_url: string;
  trigger_id: string;
  type: "block_actions";
  user: ActionUser;
}

interface ViewSubmissionPayload {
  type: "view_submission";
  user: ActionUser;
  view: {
    callback_id: string;
    private_metadata: string;
    state: { values: Record<string, Record<string, { value?: string }>> };
  };
}

type InteractivePayload = BlockActionsPayload | ViewSubmissionPayload;

interface SocketEnvelope {
  envelope_id?: string;
  payload?: InteractivePayload;
  reason?: string;
  type: string;
}

interface ModalContext {
  channel: string;
  kind: string;
  ts: string;
}

const persona = { username: "Autumn Billing", icon_emoji: ":autumn:" };

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Run through: infisical run --env=dev --path=/slack -- bun packages/slack/scripts/sandbox-bot.ts`
    );
  }
  return value;
}

async function slack(
  method: string,
  body: Record<string, Json>,
  token = requireEnv("SLACK_BOT_TOKEN"),
  encoding: "json" | "form" = "json"
): Promise<SlackResponse> {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type":
        encoding === "json"
          ? "application/json; charset=utf-8"
          : "application/x-www-form-urlencoded",
    },
    body:
      encoding === "json"
        ? JSON.stringify(body)
        : new URLSearchParams(
            Object.entries(body).map(([key, value]) => [key, String(value)])
          ).toString(),
  });
  const result: SlackResponse = await response.json();
  if (!result.ok) {
    console.error(
      `${method} failed: ${result.error} ${(result.response_metadata?.messages ?? []).join(" | ")}`
    );
  }
  return result;
}

const text = (value: string): Block => ({ type: "mrkdwn", text: value });
const plain = (value: string): Block => ({
  type: "plain_text",
  text: value,
  emoji: true,
});
const section = (value: string): Block => ({
  type: "section",
  text: text(value),
});
const context = (value: string): Block => ({
  type: "context",
  elements: [text(value)],
});
const fields = (pairs: [string, string][]): Block => ({
  type: "section",
  fields: pairs.map(([label, value]) => text(`*${label}*\n${value}`)),
});
const button = (
  label: string,
  actionId: string,
  value: string,
  style?: "primary" | "danger"
): Block =>
  style
    ? { type: "button", text: plain(label), action_id: actionId, value, style }
    : { type: "button", text: plain(label), action_id: actionId, value };

function seedMessages(): { fallback: string; blocks: Block[] }[] {
  return [
    {
      fallback: "Refund request: Northwind Ltd, $1,200.00",
      blocks: [
        { type: "header", text: plain("Refund request") },
        fields([
          ["Customer", "Northwind Ltd"],
          ["Amount", "$1,200.00"],
          ["Invoice", "<https://example.com/inv/2041|INV-2041>"],
          ["Requested by", "Priya Raman"],
        ]),
        section(
          "> Double charged on the October invoice after the plan change on the 3rd."
        ),
        {
          type: "actions",
          block_id: "refund",
          elements: [
            button("Approve refund", "approve", "refund", "primary"),
            button("Deny", "deny", "refund", "danger"),
            {
              type: "overflow",
              action_id: "overflow",
              options: [
                { text: plain("View in Autumn"), value: "view" },
                { text: plain("Snooze 1 day"), value: "snooze" },
                { text: plain("Assign to me"), value: "assign" },
              ],
            },
          ],
        },
        context("Autumn · billing approvals · expires in 48h"),
      ],
    },
    {
      fallback: "Plan change approval: Harbor, Pro to Scale with 20% off",
      blocks: [
        section(
          "*Harbor* wants to move from *Pro* to *Scale* with a *20% discount* for 12 months."
        ),
        fields([
          ["Current MRR", "$490"],
          ["New MRR", "$1,592"],
          ["Seats", "34"],
          ["Owner", "Daniel Ortiz"],
        ]),
        {
          type: "actions",
          block_id: "plan",
          elements: [
            button("Approve", "approve", "plan", "primary"),
            button("Edit discount", "edit_discount", "plan"),
            button("Deny", "deny", "plan", "danger"),
          ],
        },
      ],
    },
    {
      fallback: "Usage limit: Acme at 95% of API credits",
      blocks: [
        section(
          ":warning: *Acme Corp* has used *95%* of its monthly API credits (1.9M of 2M)."
        ),
        {
          type: "actions",
          block_id: "limit",
          elements: [
            {
              type: "static_select",
              action_id: "limit_select",
              placeholder: plain("Raise limit to…"),
              options: [
                { text: plain("2.5M credits"), value: "2.5M" },
                { text: plain("3M credits"), value: "3M" },
                { text: plain("5M credits"), value: "5M" },
              ],
            },
            button("Keep limit", "approve", "limit"),
          ],
        },
        context("Overage billed at $0.40 per 1k credits if raised"),
      ],
    },
    {
      fallback: "Support agent drafted a reply to sarah@harbor.io",
      blocks: [
        section(
          "*Support agent* drafted a reply to *sarah@harbor.io* about _Invoice question for October_"
        ),
        section(
          "> Hi Sarah, thanks for flagging this. The October invoice included a prorated charge for the Scale upgrade on the 14th. I've attached a breakdown, and the next invoice will be back to the normal amount."
        ),
        {
          type: "actions",
          block_id: "draft",
          elements: [
            button("Send reply", "approve", "draft", "primary"),
            button("Edit", "edit_draft", "draft"),
            button("Discard", "deny", "draft", "danger"),
          ],
        },
        context("Drafted from 4 messages in the thread · confidence high"),
      ],
    },
    {
      fallback: "Deploy approval: billing-api v2.14 to production",
      blocks: [
        section("*Deploy approval* · `billing-api` *v2.14* → production"),
        fields([
          ["Changes", "12 commits · 3 migrations"],
          ["Requested by", "Sarah Kim"],
        ]),
        {
          type: "actions",
          block_id: "deploy",
          elements: [
            button("Approve deploy", "approve", "deploy", "primary"),
            button("Reject", "deny", "deploy", "danger"),
            {
              type: "button",
              text: plain("View diff"),
              action_id: "link",
              url: "https://example.com/compare/v2.13...v2.14",
            },
          ],
        },
      ],
    },
    {
      fallback: "Poll: which pricing page variant ships?",
      blocks: [
        section("*Poll* · Which pricing page variant ships on Monday?"),
        {
          type: "actions",
          block_id: "poll",
          elements: [
            button("A · Usage-first (0)", "vote_A", "A"),
            button("B · Seats-first (0)", "vote_B", "B"),
            button("C · Calculator (0)", "vote_C", "C"),
          ],
        },
        context("Anonymous · closes Friday 17:00"),
      ],
    },
  ];
}

const resolvedLabels: Record<string, [string, string]> = {
  refund: ["Refund approved", "Refund denied"],
  plan: ["Plan change approved", "Plan change denied"],
  limit: ["Limit kept at 2M", "Limit change denied"],
  draft: ["Reply sent", "Draft discarded"],
  deploy: ["Deploy approved", "Deploy rejected"],
};

function resolveBlocks(blocks: Block[], kind: string, line: string): Block[] {
  return blocks
    .filter((block) => !(block.type === "actions" && block.block_id === kind))
    .filter((block) => block.type !== "context")
    .concat(context(line));
}

const votes: Record<string, Record<string, Set<string>>> = {};

function pollBlocks(blocks: Block[], ts: string): Block[] {
  const tally = votes[ts] ?? {};
  const labels: Record<string, string> = {
    A: "A · Usage-first",
    B: "B · Seats-first",
    C: "C · Calculator",
  };
  return blocks.map((block) =>
    block.block_id === "poll"
      ? {
          ...block,
          elements: Object.entries(labels).map(([key, label]) =>
            button(`${label} (${tally[key]?.size ?? 0})`, `vote_${key}`, key)
          ),
        }
      : block
  );
}

function reasonModal(
  meta: ModalContext,
  title: string,
  label: string,
  callbackId: string
): Block {
  return {
    type: "modal",
    callback_id: callbackId,
    private_metadata: JSON.stringify(meta),
    title: plain(title),
    submit: plain("Submit"),
    close: plain("Cancel"),
    blocks: [
      {
        type: "input",
        block_id: "reason",
        label: plain(label),
        element: {
          type: "plain_text_input",
          action_id: "value",
          multiline: true,
        },
      },
    ],
  };
}

function stamp(): string {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function handleBlockActions(payload: BlockActionsPayload): Promise<void> {
  const action = payload.actions[0];
  if (!action) {
    return;
  }
  const channel = payload.channel.id;
  const ts = payload.message.ts;
  const kind = action.value ?? "";
  const who = `<@${payload.user.id}>`;

  if (action.action_id === "approve") {
    const label = resolvedLabels[kind]?.[0] ?? "Approved";
    await slack("chat.update", {
      channel,
      ts,
      text: label,
      blocks: resolveBlocks(
        payload.message.blocks,
        kind,
        `:white_check_mark: ${label} by ${who} · ${stamp()}`
      ),
    });
    return;
  }

  if (action.action_id === "deny") {
    await slack("views.open", {
      trigger_id: payload.trigger_id,
      view: reasonModal(
        { channel, ts, kind },
        "Deny request",
        "Reason (shared in the channel)",
        "deny_modal"
      ),
    });
    return;
  }

  if (action.action_id === "edit_discount") {
    await slack("views.open", {
      trigger_id: payload.trigger_id,
      view: reasonModal(
        { channel, ts, kind },
        "Edit discount",
        "New discount and term, e.g. 15% for 6 months",
        "discount_modal"
      ),
    });
    return;
  }

  if (action.action_id === "edit_draft") {
    await slack("views.open", {
      trigger_id: payload.trigger_id,
      view: reasonModal(
        { channel, ts, kind },
        "Edit reply",
        "Reply to sarah@harbor.io",
        "draft_modal"
      ),
    });
    return;
  }

  if (action.action_id === "limit_select" && action.selected_option) {
    const label = `Limit raised to ${action.selected_option.text.text}`;
    await slack("chat.update", {
      channel,
      ts,
      text: label,
      blocks: resolveBlocks(
        payload.message.blocks,
        "limit",
        `:white_check_mark: ${label} by ${who} · ${stamp()}`
      ),
    });
    return;
  }

  if (action.action_id.startsWith("vote_")) {
    const pollVotes = votes[ts] ?? {};
    votes[ts] = pollVotes;
    for (const voters of Object.values(pollVotes)) {
      voters.delete(payload.user.id);
    }
    const choice = pollVotes[kind] ?? new Set<string>();
    choice.add(payload.user.id);
    pollVotes[kind] = choice;
    await slack("chat.update", {
      channel,
      ts,
      text: "Poll",
      blocks: pollBlocks(payload.message.blocks, ts),
    });
    return;
  }

  if (action.action_id === "overflow" && action.selected_option) {
    await fetch(payload.response_url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        response_type: "ephemeral",
        replace_original: false,
        text: `${action.selected_option.text.text}: done (sandbox)`,
      }),
    });
  }
}

async function handleViewSubmission(
  payload: ViewSubmissionPayload
): Promise<void> {
  const meta: ModalContext = JSON.parse(payload.view.private_metadata);
  const reason = payload.view.state.values.reason?.value?.value ?? "";
  const who = `<@${payload.user.id}>`;
  const history = await slack(
    "conversations.history",
    { channel: meta.channel, latest: meta.ts, inclusive: true, limit: 1 },
    undefined,
    "form"
  );
  if (!history.ok) {
    throw new Error(
      `conversations.history failed, leaving ${meta.ts} unchanged: ${history.error}`
    );
  }
  const original = history.messages?.[0]?.blocks ?? [];

  if (payload.view.callback_id === "deny_modal") {
    const label = resolvedLabels[meta.kind]?.[1] ?? "Denied";
    await slack("chat.update", {
      channel: meta.channel,
      ts: meta.ts,
      text: label,
      blocks: resolveBlocks(
        original,
        meta.kind,
        `:x: ${label} by ${who} · ${stamp()} · “${reason}”`
      ),
    });
    return;
  }

  const label =
    payload.view.callback_id === "draft_modal"
      ? "Edited reply sent"
      : `Approved with ${reason}`;
  await slack("chat.update", {
    channel: meta.channel,
    ts: meta.ts,
    text: label,
    blocks: resolveBlocks(
      original,
      meta.kind,
      `:white_check_mark: ${label} by ${who} · ${stamp()}`
    ),
  });
}

async function seed(channel: string): Promise<void> {
  await slack("conversations.join", { channel });
  for (const message of seedMessages()) {
    const result = await slack("chat.postMessage", {
      channel,
      text: message.fallback,
      blocks: message.blocks,
      ...persona,
    });
    console.log(
      result.ok
        ? `posted ${result.ts}  ${message.fallback}`
        : `failed  ${message.fallback}`
    );
  }
}

async function listen(): Promise<void> {
  const connection = await slack(
    "apps.connections.open",
    {},
    requireEnv("SLACK_APP_TOKEN")
  );
  if (!connection.url) {
    throw new Error("Could not open a Socket Mode connection");
  }
  const socket = new WebSocket(connection.url);
  socket.addEventListener("open", () =>
    console.log("socket mode connected, waiting for clicks")
  );
  socket.addEventListener("close", () => {
    console.log("socket closed, reconnecting");
    listen().catch((error: unknown) => console.error(error));
  });
  socket.addEventListener("message", (event) => {
    const envelope: SocketEnvelope = JSON.parse(String(event.data));
    if (envelope.envelope_id) {
      socket.send(JSON.stringify({ envelope_id: envelope.envelope_id }));
    }
    if (envelope.type === "disconnect") {
      socket.close();
      return;
    }
    const payload = envelope.payload;
    if (envelope.type !== "interactive" || !payload) {
      return;
    }
    console.log(`${payload.type} from ${payload.user.id}`);
    const handled =
      payload.type === "block_actions"
        ? handleBlockActions(payload)
        : handleViewSubmission(payload);
    handled.catch((error: unknown) => console.error(error));
  });
}

async function postCatalogue(channel: string): Promise<void> {
  await slack("conversations.join", { channel });
  const posted: Record<string, string> = {};
  for (const entry of catalogue) {
    const threadTs = entry.replyTo ? posted[entry.replyTo] : undefined;
    const result = await slack("chat.postMessage", {
      channel,
      text: entry.text,
      ...(entry.blocks ? { blocks: entry.blocks } : {}),
      ...(entry.attachments ? { attachments: entry.attachments } : {}),
      ...(entry.persona ?? {}),
      ...(threadTs ? { thread_ts: threadTs } : {}),
      metadata: {
        event_type: "catalogue_entry",
        event_payload: { name: entry.name },
      },
    });
    if (result.ts) {
      posted[entry.name] = result.ts;
    }
    console.log(`${result.ok ? "posted" : "FAILED"}  ${entry.name}`);
  }
  const sazabi = posted["sazabi-replica"];
  if (sazabi) {
    await slack("chat.update", {
      channel,
      ts: sazabi,
      text: "Resolved: server RevenueCat sync",
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*Resolved: server RevenueCat sync: one-off plans can't be created in RevenueCat*",
          },
        },
        {
          type: "context",
          elements: [
            { type: "mrkdwn", text: "Resolved by Sazabi · fix deployed" },
          ],
        },
      ],
    });
    console.log("updated  sazabi-replica");
  }
}

async function dump(channel: string): Promise<void> {
  const history = await slack(
    "conversations.history",
    { channel, limit: 50, include_all_metadata: true },
    undefined,
    "form"
  );
  const threads = await Promise.all(
    (history.messages ?? [])
      .filter((message) => (message.reply_count ?? 0) > 0 && message.ts)
      .map((message) =>
        slack(
          "conversations.replies",
          { channel, ts: message.ts ?? "", include_all_metadata: true },
          undefined,
          "form"
        )
      )
  );
  const directory = new URL("../tests/fixtures/", import.meta.url);
  await mkdir(directory, { recursive: true });
  const file = new URL(`${channel}-${Date.now()}.json`, directory);
  await Bun.write(file, JSON.stringify({ history, threads }, null, 2));
  console.log(`wrote ${file.pathname}`);
}

const COMMANDS: ReadonlySet<string> = new Set([
  "seed",
  "catalogue",
  "dump",
  "listen",
]);

const [command, channel] = process.argv.slice(2);

if (command !== undefined && COMMANDS.has(command)) {
  assertSandboxTeam((await slack("auth.test", {})).team_id);
}

if (command === "seed" && channel) {
  await seed(channel);
} else if (command === "catalogue" && channel) {
  await postCatalogue(channel);
} else if (command === "dump" && channel) {
  await dump(channel);
} else if (command === "listen") {
  await listen();
} else {
  console.log(
    "usage: bun packages/slack/scripts/sandbox-bot.ts seed|catalogue|dump <channelId> | listen"
  );
}
