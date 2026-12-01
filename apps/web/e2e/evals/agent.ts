import type { Page } from "@playwright/test";
import { MCP_HEADERS } from "../agents";

const MAX_TURNS = 16;
const MAX_ATTEMPTS = 8;
const RETRIED = new Set([408, 429, 500, 502, 503, 504, 529]);

const SYSTEM = `You act for the signed-in Avazal user through the Avazal tools. Today is ${new Date().toDateString()}. Slack tasks are in the Slack workspace called Fake Workspace. Do the whole task with the tools and never ask the user a question. When you are done, answer in one or two sentences.`;

interface McpTool {
  readonly description?: string;
  readonly inputSchema: object;
  readonly name: string;
}

type Block =
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "tool_use";
      readonly id: string;
      readonly name: string;
      readonly input: object;
    };

interface Reply {
  readonly content: readonly Block[];
  readonly stop_reason: string;
  readonly usage: Readonly<Record<string, number | null | object>>;
}

export interface Episode {
  readonly answer: string;
  readonly calls: readonly string[];
  readonly tokens: number;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const anthropic = async (body: object, attempt = 0): Promise<Reply> => {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
      "x-api-key": process.env.EVAL_ANTHROPIC_API_KEY ?? "",
    },
    body: JSON.stringify(body),
  });
  if (response.ok) {
    return (await response.json()) as Reply;
  }
  if (RETRIED.has(response.status) && attempt < MAX_ATTEMPTS) {
    await sleep(2 ** attempt * 1000 + Math.random() * 1000);
    return anthropic(body, attempt + 1);
  }
  throw new Error(`Anthropic ${response.status}: ${await response.text()}`);
};

const rpc = async (
  page: Page,
  secret: string,
  endpoint: string,
  method: string,
  params: object
) => {
  const response = await page.request.post(endpoint, {
    headers: { ...MCP_HEADERS, authorization: `Bearer ${secret}` },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });
  return (await response.json()) as {
    readonly error?: { readonly message: string };
    readonly result?: {
      readonly content?: readonly { readonly text?: string }[];
      readonly isError?: boolean;
      readonly tools?: readonly McpTool[];
    };
  };
};

export const listTools = async (page: Page, secret: string, endpoint: string) =>
  ((await rpc(page, secret, endpoint, "tools/list", {})).result?.tools ??
    []) as readonly McpTool[];

const toolResult = async (
  page: Page,
  secret: string,
  endpoint: string,
  use: Extract<Block, { type: "tool_use" }>
) => {
  const { result, error } = await rpc(page, secret, endpoint, "tools/call", {
    name: use.name,
    arguments: use.input,
  });
  return {
    type: "tool_result",
    tool_use_id: use.id,
    is_error: error !== undefined || result?.isError === true,
    content:
      error?.message ??
      (result?.content ?? []).map(({ text }) => text ?? "").join("\n"),
  };
};

const tokensOf = (usage: Reply["usage"]) =>
  [
    "input_tokens",
    "output_tokens",
    "cache_creation_input_tokens",
    "cache_read_input_tokens",
  ].reduce((sum, key) => sum + Number(usage[key] ?? 0), 0);

export const runAgent = async (input: {
  readonly endpoint: string;
  readonly model: string;
  readonly page: Page;
  readonly prompt: string;
  readonly secret: string;
  readonly tools: readonly McpTool[];
}): Promise<Episode> => {
  const tools = input.tools.map((tool, index) => ({
    name: tool.name,
    description: tool.description ?? "",
    input_schema: tool.inputSchema,
    ...(index === input.tools.length - 1
      ? { cache_control: { type: "ephemeral" } }
      : {}),
  }));
  const messages: object[] = [{ role: "user", content: input.prompt }];
  const calls: string[] = [];
  let tokens = 0;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const reply = await anthropic({
      model: input.model,
      max_tokens: 4096,
      system: SYSTEM,
      tools,
      messages,
    });
    tokens += tokensOf(reply.usage);
    messages.push({ role: "assistant", content: reply.content });
    const uses = reply.content.filter(
      (block): block is Extract<Block, { type: "tool_use" }> =>
        block.type === "tool_use"
    );
    if (reply.stop_reason !== "tool_use" || uses.length === 0) {
      const answer = reply.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("\n");
      return { answer, calls, tokens };
    }
    calls.push(
      ...uses.map((use) => {
        const action = (use.input as { action?: unknown; type?: unknown })
          .action;
        return typeof action === "string" ? `${use.name}.${action}` : use.name;
      })
    );
    messages.push({
      role: "user",
      content: await Promise.all(
        uses.map((use) =>
          toolResult(input.page, input.secret, input.endpoint, use)
        )
      ),
    });
  }
  return { answer: "", calls, tokens };
};
