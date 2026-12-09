import type { AskAction } from "@avazal/schema/agents/runs/events";
import type {
  HomeAsk,
  HomeModel,
  HomeSettings,
  InFlightAsk,
  SetupStep,
} from "@avazal/schema/assistant/home-model";
import { AskBlockRef } from "@avazal/schema/assistant/intent";
import type { OwedItem } from "@avazal/schema/assistant/owed";
import type { TrackStage } from "@avazal/schema/assistant/tracking";
import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import { messageId } from "@avazal/schema/public/ids";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import type { Block, SlackOption } from "@avazal/schema/slack/blocks";
import type { HomeView } from "@avazal/schema/slack/views";
import { escapeMrkdwn } from "@avazal/search/text/slack";
import { Array as Arr, type DateTime, Schema } from "effect";
import { callValue, encodeIntent } from "./intents";
import { clip, linked, linkUrl, note, plain, section } from "./text";
import { ageOf, clockOf, shortDateOf, unixOf } from "./times";

export interface HomeLinks {
  readonly web: string;
}

const ASK_MAX = 280;
const NAME_MAX = 80;
const OPTION_VALUE_MAX = 150;
const DIRECT_KINDS: ReadonlySet<string> = new Set(["dm", "group", "self"]);
const FLIGHT_STAGES = ["claimed", "shipped", "told"] as const;

const encodeAskBlockId = Schema.encodeSync(AskBlockRef);

const STAGE_LABEL: Readonly<Record<(typeof FLIGHT_STAGES)[number], string>> = {
  claimed: "Claimed",
  shipped: "Shipped",
  told: "Told",
};

const header = (blockId: string, text: string): Block => ({
  type: "header",
  block_id: blockId,
  text: plain(text, 150),
});

const linkButton = (suffix: string, label: string, url: string) => ({
  type: "button" as const,
  action_id: `link:${suffix}`,
  text: plain(label, 75),
  url,
});

const callButton = (actionId: string, label: string, action: AskAction) => ({
  type: "button" as const,
  action_id: actionId,
  text: plain(label, 75),
  value: callValue(action),
});

const firstLine = (text: string) =>
  clip((text.split("\n")[0] ?? "").trim() || "A message", ASK_MAX);

const isDirect = (ask: HomeAsk) =>
  ask.conversationKind !== undefined && DIRECT_KINDS.has(ask.conversationKind);

const whereOf = (ask: HomeAsk) =>
  isDirect(ask) ? "Direct message" : `#${clip(ask.conversationName, NAME_MAX)}`;

const fromOf = ({ author }: HomeAsk) =>
  clip(
    author.external && author.workspace !== undefined
      ? `${author.name} · ${author.workspace}`
      : author.name,
    NAME_MAX * 2
  );

const decodeAskRef = Schema.decodeUnknownSync(Schema.typeSchema(AskBlockRef));

const askTarget = ({ ref }: HomeAsk) => ({
  id: messageId(ref.conversationId, ref.id),
});

const askRef = ({ ref }: HomeAsk) =>
  decodeAskRef({ conversationId: ref.conversationId, messageId: ref.id });

const askCell = (ask: HomeAsk) => {
  const text = firstLine(ask.preview);
  const url = ask.permalink === undefined ? undefined : linkUrl(ask.permalink);
  return {
    type: "rich_text" as const,
    elements: [
      {
        type: "rich_text_section" as const,
        elements: [
          url === undefined
            ? { type: "text" as const, text }
            : { type: "link" as const, url, text },
        ],
      },
    ],
  };
};

const raw = (text: string) => ({ type: "raw_text" as const, text });

const TABLE_HEADER = ["Ask", "From", "Where", "Waiting", "Action"].map(raw);

interface OwedTable {
  readonly action: (item: OwedItem) => AskAction;
  readonly caption: string;
  readonly id: string;
  readonly label: string;
  readonly suffix: string;
}

const owedTable =
  (table: OwedTable, now: DateTime.Utc) =>
  (items: readonly OwedItem[]): Block => ({
    type: "data_table",
    block_id: `owed-${table.id}-table`,
    caption: table.caption,
    page_size: 5,
    rows: [
      TABLE_HEADER,
      ...items.map((item, index) => [
        askCell(item),
        raw(fromOf(item)),
        raw(whereOf(item)),
        raw(ageOf(item.askedAt, now)),
        {
          type: "action_cell" as const,
          element: callButton(
            `Call:${table.suffix}-${index}`,
            table.label,
            table.action(item)
          ),
          fallback: raw(table.label),
        },
      ]),
    ],
  });

const more = (
  id: string,
  shown: number,
  count: number,
  links: HomeLinks
): Block[] =>
  count > shown
    ? [
        note(
          `owed-${id}-more`,
          linked(
            `${links.web}${WORKSPACE_PATHS.chat}?view=owed`,
            `${count - shown} more in Avazal`
          )
        ),
      ]
    : [];

const YOURS: OwedTable = {
  id: "yours",
  caption: "Yours",
  label: "Done",
  suffix: "done",
  action: (item) => ({
    tool: "asks_update",
    input: { ...askTarget(item), mark: "done" },
  }),
};

const CUSTOMERS: OwedTable = {
  id: "customers",
  caption: "Customers waiting",
  label: "Claim",
  suffix: "claim",
  action: (item) => ({
    tool: "asks_update",
    input: { ...askTarget(item), claimed: true },
  }),
};

const owedBlocks = (model: HomeModel, links: HomeLinks): Block[] => {
  const now = model.updatedAt;
  const stamp = `<!date^${unixOf(now)}^updated {time}|updated ${clockOf(now)}>`;
  const top: Block[] = [
    header("owed", "Owed"),
    note("owed-updated", `Asks waiting on a reply · ${stamp}`),
  ];
  if (model.yours.length === 0 && model.customers.length === 0) {
    return [
      ...top,
      section("owed-empty", "New asks show up here as they arrive."),
    ];
  }
  const yours =
    model.yours.length === 0
      ? []
      : [
          section("owed-yours", `*Yours* · ${model.counts.yours}`),
          owedTable(YOURS, now)(model.yours),
          ...more("yours", model.yours.length, model.counts.yours, links),
        ];
  const customers =
    model.customers.length === 0
      ? []
      : [
          section(
            "owed-customers",
            `*Customers waiting* · ${model.counts.customers}`
          ),
          note(
            "owed-customers-note",
            "Owed to the whole team until someone replies or claims it"
          ),
          owedTable(CUSTOMERS, now)(model.customers),
          ...more(
            "customers",
            model.customers.length,
            model.counts.customers,
            links
          ),
        ];
  return [...top, ...yours, ...customers];
};

const doneOf = (steps: readonly SetupStep[], id: SetupStep["id"]) =>
  steps.some((step) => step.id === id && step.done);

const stepLine = (done: boolean, finished: string, todo: string) =>
  `${done ? "✓" : "○"}  ${done ? finished : todo}`;

const setupBlocks = (model: HomeModel, links: HomeLinks): Block[] => {
  const { setup } = model;
  const count = setup.filter((step) => step.done).length;
  if (count === setup.length) {
    return [];
  }
  const workspace = escapeMrkdwn(clip(model.workspaceName, NAME_MAX));
  const claim = model.settings.reactionTriggers.claim;
  const is = (id: SetupStep["id"]) => doneOf(setup, id);
  const lines = [
    stepLine(
      is("slack_connected"),
      "Slack account connected",
      "Connect your Slack account"
    ),
    stepLine(
      is("app_installed"),
      `App installed in ${workspace}`,
      `Install the app in ${workspace}`
    ),
    stepLine(
      is("first_owed_cleared"),
      "First owed ask cleared",
      "Clear your first owed ask"
    ),
    stepLine(
      is("first_claim"),
      "First ask claimed",
      `Claim an ask — react :${claim}: on a thread, or use *Avazal actions* on a message`
    ),
  ];
  return [
    { type: "divider", block_id: "setup-divider" },
    header("setup", "Setup"),
    note("setup-count", `${count} of ${setup.length}`),
    section("setup-steps", lines.join("\n")),
    ...(is("notifications_reviewed")
      ? []
      : [
          {
            ...section(
              "setup-notifications",
              "○  Choose what Avazal can DM you"
            ),
            accessory: linkButton(
              "setup-review",
              "Review",
              `${links.web}${WORKSPACE_PATHS.notifications}`
            ),
          },
        ]),
  ];
};

const stageLine = (stage: TrackStage) =>
  FLIGHT_STAGES.map((step) =>
    step === stage ? `*${STAGE_LABEL[step]}*` : STAGE_LABEL[step]
  ).join(" › ");

const mergedAge = (shippedAt: DateTime.Utc | undefined, now: DateTime.Utc) => {
  if (shippedAt === undefined) {
    return "merged";
  }
  const age = ageOf(shippedAt, now);
  return age === "Yesterday" ? "merged yesterday" : `merged ${age} ago`;
};

const pullLine = (row: InFlightAsk, now: DateTime.Utc) => {
  const { pullRequest, stage } = row.tracking;
  if (pullRequest === undefined) {
    return [];
  }
  const label = `PR #${pullRequest.number}`;
  if (stage === "told") {
    return [label];
  }
  return [
    pullRequest.merged
      ? `${label} ${mergedAge(row.shippedAt, now)}`
      : `${label} open`,
  ];
};

const isDrafted = ({ tracking }: InFlightAsk) =>
  tracking.draft !== undefined &&
  tracking.draft.sentAt === undefined &&
  tracking.stage !== "told";

const progressOf = (row: InFlightAsk, now: DateTime.Utc) => {
  const { tracking } = row;
  const sentAt = tracking.draft?.sentAt;
  return [
    ...(tracking.working ? ["Avazal is working"] : []),
    ...(tracking.stage === "told"
      ? [sentAt === undefined ? "Replied" : `Replied ${shortDateOf(sentAt)}`]
      : []),
    ...pullLine(row, now),
    ...(isDrafted(row) ? ["reply drafted"] : []),
    ...(tracking.issue === undefined
      ? []
      : [escapeMrkdwn(clip(tracking.issue.identifier, NAME_MAX))]),
  ];
};

const markOption = (label: string, mark: string): SlackOption => ({
  text: plain(label, 75),
  value: callValue({ tool: "asks_update", input: { mark } }),
});

const flightAccessory = (row: InFlightAsk, index: number) => {
  const { draft, stage } = row.tracking;
  if (draft !== undefined && isDrafted(row)) {
    return {
      accessory: {
        type: "button" as const,
        action_id: `OpenModal:review-reply-${index}`,
        text: plain("Review reply", 75),
        value: encodeIntent({
          _tag: "OpenModal",
          kind: "edit_draft",
          ref: row.ask.ref,
          draftId: draft.draftId,
        }),
      },
    };
  }
  return stage === "told"
    ? {}
    : {
        accessory: {
          type: "overflow" as const,
          action_id: `Call:flight-${index}`,
          options: [
            markOption("Mark done", "done"),
            markOption("Not mine", "not_mine"),
          ],
        },
      };
};

const flightTitle = (ask: HomeAsk) => {
  const title = escapeMrkdwn(firstLine(ask.preview));
  const url = ask.permalink === undefined ? undefined : linkUrl(ask.permalink);
  return url === undefined ? `*${title}*` : `*${linked(url, title)}*`;
};

const flightPlace = (ask: HomeAsk) =>
  isDirect(ask) ? "a direct message" : escapeMrkdwn(whereOf(ask));

const flightRow =
  (now: DateTime.Utc) =>
  (row: InFlightAsk, index: number): Block[] => [
    {
      ...section(
        encodeAskBlockId(askRef(row.ask)),
        `${flightTitle(row.ask)}\n${escapeMrkdwn(clip(row.ask.author.name, NAME_MAX))} in ${flightPlace(row.ask)}`
      ),
      ...flightAccessory(row, index),
    },
    note(
      `flight-stage-${index}`,
      [stageLine(row.tracking.stage), ...progressOf(row, now)].join(" · ")
    ),
  ];

const flightBlocks = (model: HomeModel): Block[] =>
  model.inFlight.length === 0
    ? []
    : [
        { type: "divider", block_id: "flight-divider" },
        header("flight", "In flight"),
        note("flight-note", "Asks you claimed, until the customer is told"),
        ...Arr.dedupeWith(
          model.inFlight,
          (a, b) =>
            encodeAskBlockId(askRef(a.ask)) === encodeAskBlockId(askRef(b.ask))
        ).flatMap(flightRow(model.updatedAt)),
      ];

const switchRow = (
  blockId: string,
  title: string,
  on: boolean,
  offText: string,
  setting: Readonly<Record<string, unknown>>,
  actionId: string
): Block => ({
  ...section(blockId, `*${title}*\n${on ? "On" : offText}`),
  accessory: callButton(actionId, on ? "Turn off" : "Turn on", {
    tool: "settings_update",
    input: { assistant: setting },
  }),
});

const agentOption = (name: string, pick: DefaultAgent): SlackOption => ({
  text: plain(name, 75),
  value: callValue({
    tool: "settings_update",
    input: { assistant: { defaultAgent: pick } },
  }),
});

const agentSelect = (settings: HomeSettings) => {
  const options = [
    agentOption("Avazal", "avazal"),
    ...settings.agents.map(({ name, pick }) => agentOption(name, pick)),
  ].filter(({ value }) => value.length <= OPTION_VALUE_MAX);
  const current =
    settings.defaultAgent === null
      ? undefined
      : agentOption("", settings.defaultAgent).value;
  return {
    type: "static_select" as const,
    action_id: "Call:default-agent",
    initial_option:
      options.find(({ value }) => value === current) ?? options[0],
    options,
  };
};

const settingsBlocks = (settings: HomeSettings, links: HomeLinks): Block[] => {
  const emoji = settings.reactionTriggers;
  return [
    { type: "divider", block_id: "settings-divider" },
    header("settings", "Settings"),
    switchRow(
      "settings-urgent",
      "DM me urgent asks",
      settings.urgentDm,
      "Off · they show here and in Avazal",
      { notices: { urgent: { slackDm: !settings.urgentDm } } },
      "Call:urgent-dm"
    ),
    switchRow(
      "settings-agent",
      "DM me about my agents, drafts and reports",
      settings.agentDm,
      "Off",
      { notices: { agent: { slackDm: !settings.agentDm } } },
      "Call:agent-dm"
    ),
    {
      ...section(
        "settings-default-agent",
        `*Default agent*\nRuns when you react :${emoji.run}:`
      ),
      accessory: agentSelect(settings),
    },
    {
      ...section(
        "settings-reactions",
        `*Reactions*\n:${emoji.claim}: claim · :${emoji.run}: start agent · :${emoji.watch}: watch for ship · :${emoji.done}: done`
      ),
      accessory: linkButton(
        "reactions",
        "Edit on web",
        `${links.web}${WORKSPACE_PATHS.slackSettings}`
      ),
    },
    note(
      "settings-note",
      "Avazal reads your reactions and adds nothing to a message unless you turn that on."
    ),
  ];
};

export const renderHome = (model: HomeModel, links: HomeLinks): HomeView => ({
  type: "home",
  blocks: [
    ...owedBlocks(model, links),
    ...setupBlocks(model, links),
    ...flightBlocks(model),
    ...settingsBlocks(model.settings, links),
  ],
});

export const renderSignedOut = (links: HomeLinks): HomeView => ({
  type: "home",
  blocks: [
    {
      ...section("signed-out", "Sign in with Slack to see what you owe."),
      accessory: {
        ...linkButton(
          "sign-in",
          "Sign in with Slack",
          `${links.web}/sign-in/slack`
        ),
        style: "primary",
      },
    },
  ],
});
