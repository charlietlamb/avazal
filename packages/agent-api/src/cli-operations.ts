import { Option } from "effect";
import type { ApiOperation } from "./api-operation";

export interface CliCatalog<Scope> {
  readonly base: string;
  readonly operations: () => readonly ApiOperation<Scope>[];
  readonly scopeLabel: (scope: Scope) => string;
}

const widest = (values: readonly string[]) =>
  Math.max(...values.map((value) => value.length));

export const makeCliOperations = <Scope>({
  base,
  operations,
  scopeLabel,
}: CliCatalog<Scope>) => {
  const keyOf = (operation: ApiOperation<Scope>) =>
    operation.path.replace(`${base}/`, "");

  const find = (name: string) =>
    Option.fromNullable(
      operations().find(
        (operation) => keyOf(operation) === name || operation.name === name
      )
    );

  const table = () => {
    const all = operations();
    const keyWidth = widest(all.map(keyOf));
    const scopeWidth = widest(all.map(({ scope }) => scopeLabel(scope)));
    return all
      .map(
        (operation) =>
          `  ${keyOf(operation).padEnd(keyWidth)}  ${scopeLabel(operation.scope).padEnd(scopeWidth)}  ${operation.title}`
      )
      .join("\n");
  };

  const describe = (operation: ApiOperation<Scope>) =>
    [
      `${keyOf(operation)}  (POST ${operation.path})`,
      `scope: ${scopeLabel(operation.scope)}`,
      "",
      operation.description,
      "",
      "input:",
      JSON.stringify({ ...operation.inputSchema, $defs: undefined }, null, 2),
    ].join("\n");

  return { describe, find, keyOf, table };
};
