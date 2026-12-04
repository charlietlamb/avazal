import type { Harness } from "@avazal/harnesses/harness";
import type { Target } from "@avazal/harnesses/schema/harness";
import { Context, Effect, Option } from "effect";

export const usesRepos = (harness: Option.Option<Harness>) =>
  Option.exists(harness, (found) => found.repositories === "github");

export interface RepoAccessShape {
  readonly secrets: (
    organizationId: string,
    repository: string
  ) => Effect.Effect<Readonly<Record<string, string>>>;
  readonly targets: (
    organizationId: string
  ) => Effect.Effect<readonly Target[]>;
}

export class RepoAccess extends Context.Reference<RepoAccess>()(
  "@avazal/agents/RepoAccess",
  {
    defaultValue: (): RepoAccessShape => ({
      secrets: () => Effect.succeed({}),
      targets: () => Effect.succeed([]),
    }),
  }
) {}
