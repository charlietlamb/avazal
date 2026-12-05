import { Data, Either } from "effect";
import { parseJsonOrText } from "./parse-json-or-text";

export type CatalogCommand =
  | { readonly _tag: "Help" }
  | { readonly _tag: "Operations" }
  | { readonly _tag: "Describe"; readonly operation: string }
  | {
      readonly _tag: "Call";
      readonly operation: string;
      readonly body: Record<string, unknown>;
    };

export class UsageError extends Data.TaggedError("UsageError")<{
  readonly message: string;
}> {}

const FLAG = /^--([a-z][a-zA-Z0-9_]*)(?:=(.*))?$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const bodyOf = (args: readonly string[]) => {
  const body: Record<string, unknown> = {};
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? "";
    const flag = FLAG.exec(arg);
    if (flag === null) {
      const parsed = parseJsonOrText(arg);
      if (!isObject(parsed)) {
        return Either.left(
          new UsageError({
            message: `Expected a JSON object or --flag, got ${arg}`,
          })
        );
      }
      Object.assign(body, parsed);
      continue;
    }
    const [, name = "", inline] = flag;
    const next = args[index + 1];
    const raw =
      inline ?? (next === undefined || next.startsWith("--") ? "true" : next);
    if (inline === undefined && raw === next) {
      index++;
    }
    body[name] = parseJsonOrText(raw);
  }
  return Either.right(body);
};

export const parseCatalogArgs = (
  bin: string,
  args: readonly string[]
): Either.Either<CatalogCommand, UsageError> => {
  const [head, ...rest] = args;
  switch (head) {
    case undefined:
    case "help":
    case "--help":
    case "-h":
      return Either.right({ _tag: "Help" });
    case "ops":
      return Either.right({ _tag: "Operations" });
    case "describe":
      return rest[0] === undefined
        ? Either.left(
            new UsageError({ message: `Usage: ${bin} describe <operation>` })
          )
        : Either.right({ _tag: "Describe", operation: rest[0] });
    default:
      return Either.map(
        bodyOf(rest),
        (body) => ({ _tag: "Call", operation: head, body }) as const
      );
  }
};
