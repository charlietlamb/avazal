import { countBy, measure } from "./measure";
import { REPLY_CASES_A } from "./reply-cases";
import { REPLY_CASES_B } from "./reply-cases-activity";
import { REPLY_CASES_CHAT } from "./reply-cases-chat";
import type { ReplyCase, Score } from "./types";
import {
  JUDGE_PROMPT,
  type Verdict,
  verdictOf,
  voiceNoise,
  voiceScore,
} from "./voice";

const MODEL = "claude-sonnet-5-5";
const MAX_LINES = 8;
const ANSWER_LINES = 6;
const CHAT_CHARS = 120;
const HEADING = /^#{1,6}\s/gm;
const URL_PATTERN = /https?:\/\/[^\s<>|)\]"'\\]+/g;

export const REPLY_CASES = [
  ...REPLY_CASES_A,
  ...REPLY_CASES_B,
  ...REPLY_CASES_CHAT,
];

const messagesOf = ({ question, calls }: ReplyCase) => {
  if (calls.length === 0) {
    return [{ role: "user", content: question }];
  }
  const ids = calls.map((_, index) => `toolu_${index}`);
  return [
    { role: "user", content: question },
    {
      role: "assistant",
      content: calls.map(({ name, input }, index) => ({
        type: "tool_use",
        id: ids[index],
        name,
        input,
      })),
    },
    {
      role: "user",
      content: calls.map(({ result }, index) => ({
        type: "tool_result",
        tool_use_id: ids[index],
        content: JSON.stringify(result),
      })),
    },
  ];
};

const toolsOf = ({ calls }: ReplyCase) =>
  [...new Set(calls.map(({ name }) => name))].map((name) => ({
    name,
    description: `Ledger ${name.replace("_", ".")}`,
    input_schema: { type: "object", additionalProperties: true },
  }));

export interface Block {
  readonly id?: string;
  readonly input?: unknown;
  readonly name?: string;
  readonly text?: string;
  readonly type: string;
}

export interface Reply {
  readonly content: readonly Block[];
  readonly stop_reason: string;
}

const MAX_ROUNDS = 3;
const NOTHING_MORE = JSON.stringify({ items: [], events: [] });

export const complete = async (
  id: string,
  body: Record<string, unknown>
): Promise<Reply> => {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 2048, ...body }),
  });
  if (!response.ok) {
    throw new Error(
      `${id}: Anthropic API ${response.status} ${await response.text()}`
    );
  }
  return response.json();
};

export const textOf = (reply: Reply) =>
  reply.content
    .filter(({ type }) => type === "text")
    .map(({ text }) => text ?? "")
    .join("\n")
    .trim();

export const answer = async (
  replyCase: ReplyCase,
  system: string,
  messages: readonly unknown[] = messagesOf(replyCase),
  round = 1
): Promise<string> => {
  const tools = toolsOf(replyCase);
  const reply = await complete(replyCase.id, {
    system,
    messages,
    ...(tools.length === 0 ? {} : { tools }),
  });
  if (reply.stop_reason === "tool_use" && round < MAX_ROUNDS) {
    return answer(
      replyCase,
      system,
      [
        ...messages,
        { role: "assistant", content: reply.content },
        {
          role: "user",
          content: reply.content
            .filter(({ type }) => type === "tool_use")
            .map(({ id }) => ({
              type: "tool_result",
              tool_use_id: id,
              content: NOTHING_MORE,
            })),
        },
      ],
      round + 1
    );
  }
  return textOf(reply);
};

const judge = async ({ id, question }: ReplyCase, text: string) =>
  verdictOf(
    textOf(
      await complete(id, {
        max_tokens: 1024,
        system: JUDGE_PROMPT,
        messages: [
          {
            role: "user",
            content: `They asked: ${question}\n\nAvazal replied:\n${text}`,
          },
        ],
      })
    )
  );

const tooLong = ({ calls }: ReplyCase, text: string) => {
  const lines = text.split("\n").length;
  return calls.length === 0
    ? lines > 1 || text.length > CHAT_CHARS
    : lines > ANSWER_LINES;
};

export const scoreReply = (
  replyCase: ReplyCase,
  text: string,
  verdict: Verdict
): Score => {
  const allowed = new Set(
    JSON.stringify(replyCase.calls).match(URL_PATTERN) ?? []
  );
  const voice = voiceNoise(text);
  return {
    id: replyCase.id,
    ...measure([text]),
    expected: replyCase.requiredLinks.length,
    linked: countBy(replyCase.requiredLinks, (url) => text.includes(url)),
    noise: {
      headings: (text.match(HEADING) ?? []).length,
      overEightLines: Number(text.split("\n").length > MAX_LINES),
      inventedLinks: countBy(
        text.match(URL_PATTERN) ?? [],
        (url) => !allowed.has(url)
      ),
      ...voice,
      notShort: Number(!verdict.short || tooLong(replyCase, text)),
      notToThePoint: Number(!verdict.point),
      notCasual: Number(!verdict.casual || voice.aiTells > 0),
    },
    voice: voiceScore(voice, verdict, tooLong(replyCase, text)),
    text,
  };
};

export const runReplies = (instructions: string) =>
  Promise.all(
    REPLY_CASES.map(async (replyCase) => {
      const text = await answer(replyCase, instructions);
      return scoreReply(replyCase, text, await judge(replyCase, text));
    })
  );
