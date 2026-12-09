#!/usr/bin/env bun
import { parseCatalogArgs } from "@avazal/agent-api/cli-args";
import { failureText, print } from "@avazal/agent-api/cli-output";
import {
  LEDGER_API_URL,
  LEDGER_CLI_NAME,
  LEDGER_KEY_ENV,
  LEDGER_URL_ENV,
} from "@avazal/ledger/api/endpoints";
import { Console, Effect, Either, Match } from "effect";
import { callOperation } from "./client";
import { ledgerOperations } from "./operations";

const USAGE = `${LEDGER_CLI_NAME}: query Avazal from the terminal or an agent.

Usage:
  ${LEDGER_CLI_NAME} <resource>.<verb> [json] [--field value ...]
  ${LEDGER_CLI_NAME} describe <resource>.<verb>
  ${LEDGER_CLI_NAME} ops

Set ${LEDGER_KEY_ENV} to an avl_ API key. ${LEDGER_URL_ENV} defaults to ${LEDGER_API_URL}.

Examples:
  ${LEDGER_CLI_NAME} events.search --query "board deck"
  ${LEDGER_CLI_NAME} links.list '{"limit":10}'

List operations return items and nextCursor; pass it back as --cursor for the next page.
`;

const operationNamed = (name: string) =>
  ledgerOperations
    .find(name)
    .pipe(
      Effect.orElseFail(
        () =>
          `Unknown operation ${name}. Run \`${LEDGER_CLI_NAME} ops\` to list them.`
      )
    );

const program = Either.match(
  parseCatalogArgs(LEDGER_CLI_NAME, process.argv.slice(2)),
  {
    onLeft: Effect.fail,
    onRight: (command) =>
      Match.valueTags(command, {
        Help: () =>
          Console.log(`${USAGE}\nOperations:\n${ledgerOperations.table()}`),
        Operations: () => Console.log(ledgerOperations.table()),
        Describe: ({ operation }) =>
          operationNamed(operation).pipe(
            Effect.flatMap((found) => print(ledgerOperations.describe(found)))
          ),
        Call: ({ body, operation }) =>
          operationNamed(operation).pipe(
            Effect.flatMap((found) => callOperation(found.path, body)),
            Effect.flatMap(print)
          ),
      }),
  }
).pipe(
  Effect.catchAll((error: unknown) =>
    Console.error(failureText(error)).pipe(
      Effect.zipRight(Effect.sync(() => process.exit(1)))
    )
  )
);

Effect.runPromise(program);
