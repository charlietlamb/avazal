#!/usr/bin/env bun
import { LOCAL_AGENTS } from "@avazal/schema/desktop/local-mcp";
import { DOCS_URL } from "@avazal/schema/public/docs";
import {
  API_KEY_ENV,
  API_URL_ENV,
  WORK_API_ORIGIN,
} from "@avazal/schema/public/endpoints";
import { Console, Effect, Either, Match } from "effect";
import { type Command, parseArgs } from "./args";
import { callOperation, RequestFailed } from "./client";
import { listen } from "./listen";
import { mcpBridge } from "./mcp-bridge";
import { describeOperation, findOperation, operationTable } from "./operations";

const USAGE = `avazal: work in Avazal from the terminal or an agent.

Usage:
  avazal <resource>.<action> [json] [--field value ...]
  avazal describe <resource>.<action>
  avazal ops
  avazal mcp [--client <name>] [--as <handle>]
  avazal listen [cursor]

Set ${API_KEY_ENV} to a key from Settings → API keys. ${API_URL_ENV} defaults to ${WORK_API_ORIGIN}.

Docs: ${DOCS_URL}

Examples:
  avazal me.get
  avazal search.query --q "board deck"
  avazal conversations.list '{"source":"gmail","tab":"needs_reply","limit":10}'
  avazal conversations.list --source gmail --tab needs_reply --cursor <nextCursor>

List operations return items and nextCursor; pass it back as --cursor for the next page.

\`avazal mcp\` is a stdio MCP server that works through the Avazal desktop app, so it needs no key. --client names the agent (${LOCAL_AGENTS.join(", ")}) and --as picks an identity by handle.

\`avazal listen\` waits for messages that call the key's identity by @handle and prints one JSON line per prompt. Reply with messages.create, passing the prompt's conversationId as conversation and its threadRootId as thread.
`;

const print = (value: unknown) =>
  Console.log(
    typeof value === "string" ? value : JSON.stringify(value, null, 2)
  );

const operationNamed = (name: string) =>
  findOperation(name).pipe(
    Effect.orElseFail(
      () => `Unknown operation ${name}. Run \`avazal ops\` to list them.`
    )
  );

const run = (command: Command) =>
  Match.valueTags(command, {
    Help: () => Console.log(`${USAGE}\nOperations:\n${operationTable()}`),
    Operations: () => Console.log(operationTable()),
    Describe: ({ operation }) =>
      operationNamed(operation).pipe(
        Effect.flatMap((found) => print(describeOperation(found)))
      ),
    Mcp: ({ client, handle }) => mcpBridge(client, handle),
    Listen: ({ cursor }) => listen(cursor),
    Call: ({ body, operation }) =>
      operationNamed(operation).pipe(
        Effect.flatMap((found) => callOperation(found.path, body)),
        Effect.flatMap(print)
      ),
  });

const messageOf = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  "message" in body &&
  typeof body.message === "string"
    ? body.message
    : JSON.stringify(body, null, 2);

const failureText = (error: unknown) => {
  if (error instanceof RequestFailed) {
    return `HTTP ${error.status}: ${messageOf(error.body)}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};

const program = Either.match(parseArgs(process.argv.slice(2)), {
  onLeft: Effect.fail,
  onRight: run,
}).pipe(
  Effect.catchAll((error: unknown) =>
    Console.error(failureText(error)).pipe(
      Effect.zipRight(Effect.sync(() => process.exit(1)))
    )
  )
);

Effect.runPromise(program);
