import { countBy, measure } from "./measure";
import { REPLY_CASES_A } from "./reply-cases";
import { REPLY_CASES_B } from "./reply-cases-activity";
import type { ReplyCase, Score } from "./types";

const MODEL = "claude-sonnet-5-5";
const MAX_LINES = 8;
const URL_PATTERN = /https?:\/\/[^\s<>|)\]"'\\]+/g;
const PADDING = [
  /great question/i,
  /let me know if/i,
  /\bi hope\b/i,
  /here'?s a summary/i,
  /happy to help/i,
  /i'?d be happy/i,
];

export const REPLY_CASES = [...REPLY_CASES_A, ...REPLY_CASES_B];

const messagesOf = ({ question, calls }: ReplyCase) => {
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

interface Block {
  readonly id?: string;
  readonly text?: string;
  readonly type: string;
}

interface Reply {
  readonly content: readonly Block[];
  readonly stop_reason: string;
}

const MAX_ROUNDS = 3;
const NOTHING_MORE = JSON.stringify({ items: [], events: [] });

const complete = async (
  replyCase: ReplyCase,
  system: string,
  messages: readonly unknown[]
): Promise<Reply> => {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2048,
      system,
      tools: toolsOf(replyCase),
      messages,
    }),
  });
  if (!response.ok) {
    throw new Error(`${replyCase.id}: Anthropic API ${response.status}`);
  }
  return response.json();
};

export const answer = async (
  replyCase: ReplyCase,
  system: string,
  messages: readonly unknown[] = messagesOf(replyCase),
  round = 1
): Promise<string> => {
  const reply = await complete(replyCase, system, messages);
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
  return reply.content
    .filter(({ type }) => type === "text")
    .map(({ text }) => text ?? "")
    .join("\n")
    .trim();
};

export const scoreReply = (replyCase: ReplyCase, text: string): Score => {
  const allowed = new Set(
    JSON.stringify(replyCase.calls).match(URL_PATTERN) ?? []
  );
  return {
    id: replyCase.id,
    ...measure([text]),
    expected: replyCase.requiredLinks.length,
    linked: countBy(replyCase.requiredLinks, (url) => text.includes(url)),
    noise: {
      padding: countBy(PADDING, (phrase) => phrase.test(text)),
      headings: (text.match(/^#{1,6}\s/gm) ?? []).length,
      overEightLines: Number(text.split("\n").length > MAX_LINES),
      inventedLinks: countBy(
        text.match(URL_PATTERN) ?? [],
        (url) => !allowed.has(url)
      ),
    },
  };
};

export const runReplies = (instructions: string) =>
  Promise.all(
    REPLY_CASES.map(async (replyCase) =>
      scoreReply(replyCase, await answer(replyCase, instructions))
    )
  );
