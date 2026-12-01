import { Effect, Schema } from "effect";
import {
  type EntityOrganization,
  UserEntitiesFailed,
  UserEntityOptions,
} from "./user-entities-schema";

export const parseUserEntityOptions = (args: readonly string[]) =>
  Effect.gen(function* () {
    const flags = args.filter((arg) => arg.startsWith("--feature="));
    const invalid = args.some(
      (arg) =>
        arg.startsWith("-") &&
        arg !== "--apply" &&
        !arg.startsWith("--feature=")
    );
    if (invalid || flags.length !== 1) {
      return yield* new UserEntitiesFailed({
        reason:
          "Supply organization IDs/names, exactly one --feature=<unpriced entity feature>, and optionally --apply",
      });
    }
    return yield* Schema.decodeUnknown(UserEntityOptions)({
      selectors: args.filter((arg) => !arg.startsWith("--")),
      feature: flags[0]?.slice("--feature=".length),
      apply: args.includes("--apply"),
    }).pipe(
      Effect.mapError(
        () =>
          new UserEntitiesFailed({
            reason:
              "Explicit organization selectors and a nonempty feature ID are required",
          })
      )
    );
  });

export const selectEntityOrganizations = (
  selectors: readonly string[],
  organizations: readonly EntityOrganization[]
) =>
  Effect.gen(function* () {
    if (selectors.length === 0) {
      return yield* new UserEntitiesFailed({
        reason: "At least one organization selector is required",
      });
    }
    const selected = yield* Effect.forEach(selectors, (selector) => {
      const matches = organizations.filter(
        (org) =>
          org.id === selector ||
          org.name.toLowerCase() === selector.toLowerCase()
      );
      return matches.length === 1 && matches[0]
        ? Effect.succeed(matches[0])
        : Effect.fail(
            new UserEntitiesFailed({
              reason: `Organization selector ${JSON.stringify(selector)} matched ${matches.length} organizations; use a unique ID`,
            })
          );
    });
    return [...new Map(selected.map((org) => [org.id, org])).values()];
  });
