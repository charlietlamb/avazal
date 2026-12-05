import {
  bodyOf,
  type CatalogCommand,
  parseCatalogArgs,
  type UsageError,
} from "@avazal/agent-api/cli-args";
import { Either } from "effect";

export type Command =
  | CatalogCommand
  | {
      readonly _tag: "Mcp";
      readonly client: string;
      readonly handle: string | undefined;
    }
  | { readonly _tag: "Listen"; readonly cursor: string | undefined };

export const parseArgs = (
  args: readonly string[]
): Either.Either<Command, UsageError> => {
  const [head, ...rest] = args;
  switch (head) {
    case "mcp":
      return Either.map(bodyOf(rest), (flags) => ({
        _tag: "Mcp" as const,
        client: typeof flags.client === "string" ? flags.client : "mcp",
        handle: typeof flags.as === "string" ? flags.as : undefined,
      }));
    case "listen":
      return Either.right({ _tag: "Listen" as const, cursor: rest[0] });
    default:
      return parseCatalogArgs("avazal", args);
  }
};
