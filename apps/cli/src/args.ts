import { Data, Either } from "effect";

export type Command =
  | { readonly _tag: "Help" }
  | { readonly _tag: "Operations" }
  | {
      readonly _tag: "Mcp";
      readonly client: string;
      readonly handle: string | undefined;
    }
  | { readonly _tag: "Listen"; readonly cursor: string | undefined }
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

const parseValue = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const bodyOf = (args: readonly string[]) => {
  const body: Record<string, unknown> = {};
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? "";
    const flag = FLAG.exec(arg);
    if (flag === null) {
      const parsed = parseValue(arg);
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
    body[name] = parseValue(raw);
  }
  return Either.right(body);
};

export const parseArgs = (
  args: readonly string[]
): Either.Either<Command, UsageError> => {
  const [head, ...rest] = args;
  switch (head) {
    case undefined:
    case "help":
    case "--help":
    case "-h":
      return Either.right({ _tag: "Help" });
    case "ops":
      return Either.right({ _tag: "Operations" });
    case "mcp":
      return Either.map(bodyOf(rest), (flags) => ({
        _tag: "Mcp" as const,
        client: typeof flags.client === "string" ? flags.client : "mcp",
        handle: typeof flags.as === "string" ? flags.as : undefined,
      }));
    case "listen":
      return Either.right({ _tag: "Listen", cursor: rest[0] });
    case "describe":
      return rest[0] === undefined
        ? Either.left(
            new UsageError({ message: "Usage: avazal describe <operation>" })
          )
        : Either.right({ _tag: "Describe", operation: rest[0] });
    default:
      return Either.map(
        bodyOf(rest),
        (body) => ({ _tag: "Call", operation: head, body }) as const
      );
  }
};
