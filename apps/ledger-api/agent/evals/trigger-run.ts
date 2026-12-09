import { turnMessage, turnText } from "@avazal/ledger/agent/agent-message";
import { mcpOperations } from "@avazal/ledger/api/catalog";
import { Option } from "effect";
import { POST_IN, postInSpec } from "../lib/trigger-turn";
import { countBy, measure } from "./measure";
import { type Block, complete, type Reply, textOf } from "./reply-run";
import type { TriggerCase } from "./trigger-cases";
import type { Score } from "./types";
import { voiceNoise } from "./voice";

const NO_REPLY = "no_reply";
const MAX_ROUNDS = 10;
const MAX_LINES = 10;
const URL_PATTERN = /https?:\/\/[^\s<>|)\]"'\\]+/g;

const NO_REPLY_TOOL = {
  name: NO_REPLY,
  description:
    "End your turn without sending a reply. Use this when nothing needs to be said, such as when a scheduled check finds nothing to report or an action you already took is the whole answer.",
  input_schema: {
    type: "object",
    properties: {
      reason: {
        type: "string",
        description:
          "Why no reply is needed. Kept in the session history and traces; never sent.",
      },
    },
    additionalProperties: false,
  },
};

const POST_IN_TOOL = {
  name: POST_IN,
  description: postInSpec.description,
  input_schema: postInSpec.inputSchema,
};

const recordOf = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};

const branchesOf = (schema: Record<string, unknown>) =>
  [schema.anyOf, schema.oneOf, schema.allOf].flatMap((branches) =>
    Array.isArray(branches) ? branches.map(recordOf) : []
  );

const flatSchema = (schema: Record<string, unknown>) => {
  const branches = branchesOf(schema);
  return branches.length === 0
    ? schema
    : {
        type: "object",
        properties: Object.assign(
          {},
          ...branches.map(({ properties }) => recordOf(properties))
        ),
      };
};

const TOOLS = [
  ...mcpOperations().map(({ name, description, inputSchema }) => ({
    name,
    description,
    input_schema: flatSchema(recordOf(inputSchema)),
  })),
  NO_REPLY_TOOL,
  POST_IN_TOOL,
];

export type Complete = (
  id: string,
  body: Record<string, unknown>
) => Promise<Reply>;

export interface TriggerOutcome {
  readonly calls: readonly string[];
  readonly held?: string;
  readonly postedIn?: string;
  readonly text?: string;
}

const toolUses = (reply: Reply) =>
  reply.content.filter(({ type }) => type === "tool_use");

const resultOf = (triggerCase: TriggerCase, { name = "", input }: Block) =>
  JSON.stringify(
    triggerCase.world[name]?.(recordOf(input)) ?? { error: "unknown tool" }
  );

export const runTrigger = async (
  triggerCase: TriggerCase,
  system: string,
  ask: Complete = complete
): Promise<TriggerOutcome> => {
  const calls: string[] = [];
  const messages: unknown[] = [
    {
      role: "user",
      content: turnMessage(triggerCase.instruction, triggerCase.event),
    },
  ];
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const reply = await ask(triggerCase.id, { system, messages, tools: TOOLS });
    const uses = toolUses(reply);
    calls.push(...uses.map(({ name = "" }) => name));
    const quiet = uses.find(({ name }) => name === NO_REPLY);
    if (quiet !== undefined) {
      const { reason } = recordOf(quiet.input);
      return { calls, held: typeof reason === "string" ? reason : "" };
    }
    const posted = uses.find(({ name }) => name === POST_IN);
    if (posted !== undefined) {
      const { channels } = recordOf(posted.input);
      return { calls, postedIn: String(channels) };
    }
    if (reply.stop_reason !== "tool_use") {
      const text = Option.getOrUndefined(
        turnText(textOf(reply), triggerCase.links, MAX_LINES)
      );
      return text === undefined ? { calls } : { calls, text };
    }
    messages.push(
      { role: "assistant", content: reply.content },
      {
        role: "user",
        content: uses.map((use) => ({
          type: "tool_result",
          tool_use_id: use.id,
          content: resultOf(triggerCase, use),
        })),
      }
    );
  }
  return { calls };
};

export const scoreTrigger = (
  { id, expect, links }: TriggerCase,
  { calls, held, postedIn, text = "" }: TriggerOutcome
): Score => {
  const sent = held === undefined && postedIn === undefined && text !== "";
  const lower = text.toLowerCase();
  const allowed = new Set(links.map(({ url }) => url));
  const lookups = calls.filter(
    (name) => name !== NO_REPLY && name !== POST_IN
  ).length;
  return {
    id,
    ...(sent ? measure([text]) : measure([])),
    expected: expect.send ? expect.mentions.length : 0,
    linked: expect.send
      ? countBy(expect.mentions, (word) => lower.includes(word))
      : 0,
    noise: {
      wrongOutcome: Number(sent !== expect.send || postedIn !== undefined),
      noLookup: Number(expect.send && lookups === 0),
      lostCasing: expect.send
        ? countBy(
            expect.cased ?? [],
            (name) => lower.includes(name.toLowerCase()) && !text.includes(name)
          )
        : 0,
      overTenLines: Number(text.split("\n").length > MAX_LINES),
      inventedLinks: countBy(
        text.match(URL_PATTERN) ?? [],
        (url) => !allowed.has(url)
      ),
      ...(sent ? voiceNoise(text) : {}),
    },
    text: sent ? text : `(quiet) ${held ?? "no text"}`,
  };
};

export const runTriggers = (
  cases: readonly TriggerCase[],
  instructions: string
) =>
  Promise.all(
    cases.map(async (triggerCase) =>
      scoreTrigger(triggerCase, await runTrigger(triggerCase, instructions))
    )
  );
