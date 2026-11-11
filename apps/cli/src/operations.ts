import {
  PUBLIC_OPERATIONS,
  type PublicOperation,
} from "@avazal/schema/public/catalog";
import { Option } from "effect";

const keyOf = (operation: PublicOperation) =>
  operation.path.replace("/v1/", "");

export const findOperation = (name: string) =>
  Option.fromNullable(
    PUBLIC_OPERATIONS.find(
      (operation) => keyOf(operation) === name || operation.name === name
    )
  );

export const operationTable = () => {
  const width = Math.max(...PUBLIC_OPERATIONS.map((op) => keyOf(op).length));
  return PUBLIC_OPERATIONS.map(
    (operation) =>
      `  ${keyOf(operation).padEnd(width)}  ${(operation.scope ?? "any").padEnd(15)}  ${operation.title}`
  ).join("\n");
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
