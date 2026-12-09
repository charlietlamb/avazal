import type { MessageRef } from "@avazal/schema/ambient/classification";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import type { ModalBlock, SlackOption } from "@avazal/schema/slack/blocks";
import type { ModalView } from "@avazal/schema/slack/views";
import { escapeMrkdwn } from "@avazal/search/text/slack";
import { DateTime, Schema } from "effect";
import { clip, markup, mrkdwn, plain } from "./text";
import { shortDateOf } from "./times";

export const ShortcutChoice = Schema.Literal(
  "claim",
  "start_agent",
  "watch",
  "link"
);
export type ShortcutChoice = typeof ShortcutChoice.Type;

export interface AskHeader {
  readonly author: string | undefined;
  readonly channel: string;
  readonly text: string;
  readonly ts: string;
}

export interface ShortcutPicks {
  readonly agents: readonly SlackOption[];
  readonly issues: readonly SlackOption[];
  readonly ships: readonly SlackOption[];
}

const encodeIntent = Schema.encodeSync(Schema.parseJson(AssistantIntent));

const CHOICE_LABELS: Readonly<Record<ShortcutChoice, string>> = {
  claim: "Claim it",
  start_agent: "Start an agent",
  watch: "Watch for the fix to ship",
  link: "Link to an issue",
};

const SUBMIT: Readonly<Record<ShortcutChoice, string>> = {
  claim: "Claim",
  start_agent: "Start",
  watch: "Watch",
  link: "Link",
};

const option = (value: string, label: string): SlackOption => ({
  text: plain(label, 75),
  value,
});

const CHOICE_OPTIONS = ShortcutChoice.literals.map((choice) =>
  option(choice, CHOICE_LABELS[choice])
);

const seconds = (ts: string) => ts.split(".")[0] ?? "0";

export const askHeaderBlocks = (header: AskHeader): readonly ModalBlock[] => [
  {
    type: "context",
    block_id: "ask-meta",
    elements: [
      {
        type: "mrkdwn",
        text: `${header.author === undefined ? "Someone" : `<@${header.author}>`} in <#${header.channel}> · <!date^${seconds(header.ts)}^{date_short_pretty} at {time}|a message>`,
      },
    ],
  },
  {
    type: "section",
    block_id: "ask-quote",
    text: mrkdwn(`“${header.text}”`, 3000),
  },
];

const note = (blockId: string, text: string): ModalBlock => ({
  type: "section",
  block_id: blockId,
  text: mrkdwn(text, 3000),
});

const select = (
  blockId: string,
  label: string,
  options: readonly SlackOption[],
  empty: string
): ModalBlock => {
  const [first] = options;
  return first === undefined
    ? note(`${blockId}-empty`, empty)
    : {
        type: "input",
        block_id: blockId,
        label: plain(label, 2000),
        element: {
          type: "static_select",
          action_id: blockId,
          options: options.slice(0, 100),
          initial_option: first,
        },
      };
};

const agentInput = (agents: readonly SlackOption[]): readonly ModalBlock[] => {
  const [first] = agents;
  return first === undefined
    ? [note("agent-empty", "No agents are connected yet. Add one in Avazal.")]
    : [
        {
          type: "input",
          block_id: "agent",
          label: plain("Agent", 2000),
          element: {
            type: "radio_buttons",
            action_id: "agent",
            options: agents.slice(0, 10),
            initial_option: first,
          },
        },
      ];
};

const fieldsOf = (
  choice: ShortcutChoice,
  picks: ShortcutPicks
): readonly ModalBlock[] => {
  switch (choice) {
    case "claim":
      return [
        note(
          "claim-note",
          "It moves to In flight in your Home and off Customers waiting for everyone else."
        ),
      ];
    case "start_agent":
      return agentInput(picks.agents);
    case "watch":
      return [
        select(
          "ship",
          "Pull request or issue",
          picks.ships,
          "No open pull requests or issues to watch yet."
        ),
        note(
          "watch-note",
          "When it merges, you get a reply in a DM to send or edit."
        ),
      ];
    case "link":
      return [
        select("issue", "Issue", picks.issues, "No issues to link yet."),
        note(
          "link-note",
          "The link shows in Avazal and in your Home. Nothing is posted in Slack."
        ),
      ];
    default:
      return choice satisfies never;
  }
};

export const pickAgentModal = (input: {
  readonly header: readonly ModalBlock[];
  readonly agents: readonly SlackOption[];
  readonly ref: MessageRef;
}): ModalView => ({
  type: "modal",
  callback_id: "pick_agent",
  title: plain("Start an agent", 24),
  submit: plain("Start", 24),
  close: plain("Cancel", 24),
  private_metadata: encodeIntent({
    _tag: "OpenModal",
    kind: "pick_agent",
    ref: input.ref,
  }),
  blocks: [...input.header, ...agentInput(input.agents)],
});

export interface EditDraftInput {
  readonly ask: MessageRef;
  readonly author: string;
  readonly channel: string;
  readonly draftId: string;
  readonly fixedBy: string;
  readonly quote: string;
  readonly reply: string;
  readonly workspace: string | undefined;
}

const REPLY_MAX = 3000;

const askedAt = (ts: string) => {
  const unix = seconds(ts);
  return `<!date^${unix}^{date_short_pretty}|${shortDateOf(DateTime.unsafeMake(Number(unix) * 1000))}>`;
};

export const editDraftModal = (input: EditDraftInput): ModalView => ({
  type: "modal",
  callback_id: "edit_draft",
  title: plain("Edit reply", 24),
  submit: plain("Send", 24),
  close: plain("Cancel", 24),
  private_metadata: encodeIntent({
    _tag: "OpenModal",
    kind: "edit_draft",
    ref: input.ask,
    draftId: input.draftId,
  }),
  blocks: [
    {
      type: "context",
      block_id: "ask-meta",
      elements: [
        markup(
          `${escapeMrkdwn(input.author)}${input.workspace === undefined ? "" : ` at ${escapeMrkdwn(input.workspace)}`} in <#${escapeMrkdwn(input.channel)}> · ${askedAt(input.ask.id)}`,
          3000
        ),
      ],
    },
    {
      type: "section",
      block_id: "ask-quote",
      text: mrkdwn(`“${input.quote}”`, 3000),
    },
    {
      type: "input",
      block_id: "reply",
      label: plain("Your reply", 2000),
      hint: plain(
        `Posts as you in the thread. Fixed by ${input.fixedBy}.`,
        2000
      ),
      element: {
        type: "plain_text_input",
        action_id: "reply",
        multiline: true,
        max_length: REPLY_MAX,
        initial_value: clip(input.reply, REPLY_MAX),
      },
    },
  ],
});

export const shortcutModal = (input: {
  readonly choice: ShortcutChoice;
  readonly header: readonly ModalBlock[];
  readonly picks: ShortcutPicks;
  readonly ref: MessageRef;
}): ModalView => ({
  type: "modal",
  callback_id: "shortcut",
  title: plain("Avazal actions", 24),
  submit: plain(SUBMIT[input.choice], 24),
  close: plain("Cancel", 24),
  private_metadata: encodeIntent({
    _tag: "OpenModal",
    kind: "shortcut",
    ref: input.ref,
  }),
  blocks: [
    ...input.header,
    {
      type: "input",
      block_id: "action",
      dispatch_action: true,
      label: plain("Action", 2000),
      element: {
        type: "radio_buttons",
        action_id: "OpenModal:action",
        options: CHOICE_OPTIONS,
        initial_option: option(input.choice, CHOICE_LABELS[input.choice]),
      },
    },
    { type: "divider", block_id: "fields-divider" },
    ...fieldsOf(input.choice, input.picks),
  ],
});
