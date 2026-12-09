import { type JevMeterShape, metered } from "@avazal/jev/jev-meter";
import { Duration, Effect, Option } from "effect";
import { TRIGGER_USAGE_METER } from "../schema/usage";
import type { AgentTurn, AgentTurnReply } from "./agent-turn";

export const AGENT_MESSAGE = "Avazal is sending a message.";

export interface Link {
  readonly label: string;
  readonly url: string;
}

export interface AgentMessage {
  readonly address: string;
  readonly event: unknown;
  readonly instruction: string;
  readonly lines?: number;
  readonly links: readonly Link[];
  readonly orgId: string;
}

const DEFAULT_LINES = 3;
const CHARS_PER_LINE = 200;
const WORST_TURN_USD = 0.05;
const INPUT_USD_PER_TOKEN = 3 / 1_000_000;
const OUTPUT_USD_PER_TOKEN = 15 / 1_000_000;
const TIMEOUT = Duration.seconds(30);

export const linkKey = (index: number) => `LINK${index + 1}`;

export const keyedLinks = () => {
  const links: Link[] = [];
  const key = (link: Link | undefined) => {
    if (link === undefined) {
      return;
    }
    links.push(link);
    return linkKey(links.length - 1);
  };
  return { links, key };
};

export const escapeMrkdwn = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const data = (value: unknown) =>
  JSON.stringify(value, null, 2).replaceAll("<", "\\u003c");

export const turnMessage = (instruction: string, event: unknown) =>
  [
    AGENT_MESSAGE,
    `<instruction>\n${instruction.trim()}\n</instruction>`,
    `<event>\n${data(event)}\n</event>`,
  ].join("\n");

const SLACK_LINK = /<([^<>|]+)(?:\|([^<>]*))?>/g;
const BARE_URL = /\b(?:https?:\/\/|www\.)\S+/gi;
const MARKS = /[\uE000-\uE002\p{Bidi_Control}]/gu;
const MARK = /\uE000(\d+)\uE002([^\uE001]*)\uE001/g;
const KEY = /^LINK(\d+)$/;
const SPACES = /[ \t]+/g;

const tidy = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(SPACES, " ").trim())
    .filter((line) => line !== "");

const indexOf = (target: string, links: readonly Link[]) => {
  const index = Number(KEY.exec(target.trim().toUpperCase())?.[1] ?? 0) - 1;
  return index >= 0 && index < links.length ? index : undefined;
};

const shown = ({ url, label }: Link, written: string) => {
  const text = written.replaceAll("|", "").trim();
  return `<${url}|${text === "" ? label : text}>`;
};

export const turnText = (
  reply: string,
  links: readonly Link[],
  maxLines = DEFAULT_LINES
) => {
  const marked = reply
    .replace(MARKS, "")
    .replace(SLACK_LINK, (_, target: string, label = "") => {
      const index = indexOf(target, links);
      return index === undefined ? label : `\uE000${index}\uE002${label}\uE001`;
    })
    .replace(BARE_URL, "");
  const lines = tidy(escapeMrkdwn(marked));
  const text = lines.join("\n");
  if (
    lines.length === 0 ||
    lines.length > maxLines ||
    text.length > maxLines * CHARS_PER_LINE
  ) {
    return Option.none<string>();
  }
  const placed = new Set<number>();
  const written = text.replace(MARK, (_, at: string, label: string) => {
    const index = Number(at);
    const link = links[index];
    if (link === undefined || placed.has(index)) {
      return label;
    }
    placed.add(index);
    return shown(link, label);
  });
  const missing = links
    .filter((_, index) => !placed.has(index))
    .map((link) => shown(link, ""));
  return Option.some(
    [
      ...tidy(written),
      ...(missing.length === 0 ? [] : [missing.join(" · ")]),
    ].join("\n")
  );
};

const spentUsd = ({ inputTokens, outputTokens }: AgentTurnReply) =>
  inputTokens * INPUT_USD_PER_TOKEN + outputTokens * OUTPUT_USD_PER_TOKEN;

export const writeMessage = (
  agent: typeof AgentTurn.Service,
  meter: JevMeterShape,
  { address, event, instruction, lines, links, orgId }: AgentMessage
) =>
  metered(
    meter,
    { account: orgId, meter: TRIGGER_USAGE_METER, usd: WORST_TURN_USD },
    agent.run(address, turnMessage(instruction, event)),
    spentUsd
  ).pipe(
    Effect.timeout(TIMEOUT),
    Effect.map(({ text }) => turnText(text, links, lines)),
    Effect.catchAll((error) =>
      Effect.as(Effect.logWarning("agent message failed", error), Option.none())
    ),
    Effect.tap((text) =>
      Option.isNone(text)
        ? Effect.logWarning("agent message unwritten")
        : Effect.void
    ),
    Effect.annotateLogs({ orgId, address }),
    Effect.withSpan("AgentMessage.write")
  );
