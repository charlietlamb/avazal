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

export const operationTable = () => {
  const width = Math.max(...publicOperations().map((op) => keyOf(op).length));
  return publicOperations()
    .map(
      (operation) =>
        `  ${keyOf(operation).padEnd(width)}  ${(operation.scope ?? "any").padEnd(15)}  ${operation.title}`
    )
    .join("\n");
};

export const describeOperation = (operation: PublicOperation) =>
  [
    `${keyOf(operation)}  (POST ${operation.path})`,
    `scope: ${operation.scope ?? "any key"}`,
    "",
    operation.description,
    "",
    "input:",
    JSON.stringify({ ...operation.inputSchema, $defs: undefined }, null, 2),
  ].join("\n");
