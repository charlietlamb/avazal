#!/usr/bin/env bun
import { Console, Effect, Either, Match } from "effect";
import { type Command, parseArgs } from "./args";
import { CliUrl } from "./cli-config";
import { callOperation, RequestFailed } from "./client";
import { listen } from "./listen";
import { describeOperation, findOperation, operationTable } from "./operations";

const USAGE = `avazal: work in Avazal from the terminal or an agent.

Usage:
  avazal <resource>.<action> [json] [--field value ...]
  avazal describe <resource>.<action>
  avazal ops
  avazal mcp
  avazal listen [cursor]

Set AVAZAL_API_KEY to a key from Settings → API keys. AVAZAL_URL defaults to https://api.avazal.com.

Examples:
  avazal me.get
  avazal search.query --q "board deck"
  avazal threads.list '{"tab":"needs_reply","limit":10}'
  avazal threads.list --tab needs_reply --cursor <nextCursor>

List operations return items and nextCursor; pass it back as --cursor for the next page.

\`avazal listen\` waits for messages that call the key's identity by @handle and prints one JSON line per prompt. Reply with messages.send in the prompt's threadRootId.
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

const KEY_ENV = "AVAZAL_API_KEY";

const mcpConfig = Effect.flatMap(CliUrl, (url) =>
  print({
    mcpServers: {
      avazal: {
        type: "http",
        url: `${url}/mcp`,
        headers: { Authorization: `Bearer \${${KEY_ENV}}` },
      },
    },
  })
);

const run = (command: Command) =>
  Match.valueTags(command, {
    Help: () => Console.log(`${USAGE}\nOperations:\n${operationTable()}`),
    Operations: () => Console.log(operationTable()),
    Describe: ({ operation }) =>
      operationNamed(operation).pipe(
        Effect.flatMap((found) => print(describeOperation(found)))
      ),
    McpConfig: () => mcpConfig,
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
