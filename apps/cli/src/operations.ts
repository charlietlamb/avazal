import { scopeLabel } from "@avazal/schema/agents/agent-scopes";
import {
  type PublicOperation,
  publicOperations,
} from "@avazal/schema/public/catalog";
import { operationOf } from "@avazal/schema/public/endpoints";
import { Option } from "effect";

const keyOf = (operation: PublicOperation) => operationOf(operation.path);

export const findOperation = (name: string) =>
  Option.fromNullable(
    publicOperations().find(
      (operation) => keyOf(operation) === name || operation.name === name
    )
  );

const widest = (values: readonly string[]) =>
  Math.max(...values.map((value) => value.length));

export const operationTable = () => {
  const operations = publicOperations();
  const keyWidth = widest(operations.map(keyOf));
  const scopeWidth = widest(operations.map(({ scope }) => scopeLabel(scope)));
  return operations
    .map(
      (operation) =>
        `  ${keyOf(operation).padEnd(keyWidth)}  ${scopeLabel(operation.scope).padEnd(scopeWidth)}  ${operation.title}`
    )
    .join("\n");
};

export const describeOperation = (operation: PublicOperation) =>
  [
    `${keyOf(operation)}  (POST ${operation.path})`,
    `scope: ${scopeLabel(operation.scope)}`,
    "",
    operation.description,
    "",
    "input:",
    JSON.stringify({ ...operation.inputSchema, $defs: undefined }, null, 2),
  ].join("\n");
