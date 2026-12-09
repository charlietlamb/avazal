import { type JevMeterShape, metered } from "@avazal/jev/jev-meter";
import { Duration, Effect, Option, Schema } from "effect";
import type { AgentTurn, AgentTurnReply } from "../agent/agent-turn";
import { TRIGGER_USAGE_METER } from "../schema/usage";
import { plainText } from "../sources/slack/mapping/text-signals";
import type { Facts } from "./decide";
import { escapeMrkdwn, type FireFacts } from "./fire-text";

export const TRIGGER_TURN = "Trigger fired.";
export const LINK = "LINK";

const MAX_EVENT_TEXT = 2000;
const MAX_LINES = 3;
const MAX_CHARS = 600;
const WORST_TURN_USD = 0.05;
const INPUT_USD_PER_TOKEN = 3 / 1_000_000;
const OUTPUT_USD_PER_TOKEN = 15 / 1_000_000;
const TIMEOUT = Duration.seconds(30);

export const FiredEvent = Schema.Struct({
  event: Schema.String,
  to: Schema.Literal("owner", "channel"),
  link: Schema.optional(Schema.String),
  repo: Schema.optional(Schema.String),
  tickets: Schema.optional(
    Schema.Array(Schema.Struct({ key: Schema.String, title: Schema.String }))
  ),
  slack: Schema.optional(
    Schema.Struct({
      author: Schema.optional(Schema.String),
      channel: Schema.optional(Schema.String),
      reply: Schema.Boolean,
      text: Schema.optional(Schema.String),
    })
  ),
  problem: Schema.optional(
    Schema.Struct({
      trigger: Schema.String,
      note: Schema.String,
      postsTo: Schema.String,
      reason: Schema.String,
      hint: Schema.optional(Schema.String),
    })
  ),
});
export type FiredEvent = typeof FiredEvent.Type;

type Link = NonNullable<FireFacts["link"]>;

export const slackFacts = ({
  reply,
  channelName,
  authorName,
  messageText,
}: NonNullable<Facts["slack"]>): NonNullable<FiredEvent["slack"]> => ({
  reply,
  ...(authorName === undefined ? {} : { author: authorName }),
  ...(channelName === undefined ? {} : { channel: `#${channelName}` }),
  ...(messageText === undefined
    ? {}
    : {
        text: plainText(messageText, () => undefined).slice(0, MAX_EVENT_TEXT),
      }),
});

const data = (value: unknown) =>
  JSON.stringify(value, null, 2).replaceAll("<", "\\u003c");

export const turnMessage = (instruction: string, event: FiredEvent) =>
  [
    TRIGGER_TURN,
    `<instruction>\n${instruction.trim()}\n</instruction>`,
    `<event>\n${data(event)}\n</event>`,
  ].join("\n");

const SLACK_LINK = /<([^<>|]+)(?:\|([^<>]*))?>/g;
const BARE_URL = /\b(?:https?:\/\/|www\.)\S+/gi;
const MARKS = /[\uE000\uE001\p{Bidi_Control}]/gu;
const MARK = /\uE000([^\uE001]*)\uE001/;
const EVERY_MARK = /\uE000[^\uE001]*\uE001/g;
const SPACES = /[ \t]+/g;

const tidy = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(SPACES, " ").trim())
    .filter((line) => line !== "");

const linked = (text: string, link: Link) => {
  const placed = text.replace(MARK, (_, label: string) => {
    const shown = label.replaceAll("|", "").trim();
    return `<${link.url}|${shown === "" ? link.label : shown}>`;
  });
  return placed === text
    ? `${text}\n<${link.url}|${link.label}>`
    : tidy(placed.replace(EVERY_MARK, "")).join("\n");
};

export const turnText = (reply: string, link: Link | undefined) => {
  const marked = reply
    .replace(MARKS, "")
    .replace(SLACK_LINK, (_, url: string, label = "") =>
      link !== undefined && url.trim().toUpperCase() === LINK
        ? `\uE000${label}\uE001`
        : label
    )
    .replace(BARE_URL, "");
  const lines = tidy(escapeMrkdwn(marked));
  const text = lines.join("\n");
  if (
    lines.length === 0 ||
    lines.length > MAX_LINES ||
    text.length > MAX_CHARS
  ) {
    return Option.none<string>();
  }
  return Option.some(link === undefined ? text : linked(text, link));
};

const spentUsd = ({ inputTokens, outputTokens }: AgentTurnReply) =>
  inputTokens * INPUT_USD_PER_TOKEN + outputTokens * OUTPUT_USD_PER_TOKEN;

export interface TriggerTurn {
  readonly address: string;
  readonly event: FiredEvent;
  readonly instruction: string;
  readonly link: Link | undefined;
  readonly orgId: string;
}

export const writeTrigger = (
  agent: typeof AgentTurn.Service,
  meter: JevMeterShape,
  { address, event, instruction, link, orgId }: TriggerTurn
) =>
  metered(
    meter,
    { account: orgId, meter: TRIGGER_USAGE_METER, usd: WORST_TURN_USD },
    agent.run(address, turnMessage(instruction, event)),
    spentUsd
  ).pipe(
    Effect.timeout(TIMEOUT),
    Effect.map(({ text }) => turnText(text, link)),
    Effect.catchAll((error) =>
      Effect.as(Effect.logWarning("trigger turn failed", error), Option.none())
    ),
    Effect.tap((text) =>
      Effect.logInfo("trigger message").pipe(
        Effect.annotateLogs({
          written: Option.isSome(text) ? "agent" : "template",
        })
      )
    ),
    Effect.annotateLogs({ orgId, fireId: address }),
    Effect.withSpan("TriggerTurn.write")
  );
