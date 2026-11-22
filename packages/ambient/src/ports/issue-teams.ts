import { Context, type Effect, type Option } from "effect";
import type { IssueTeams as Teams } from "../domain/links/explicit";

export class IssueTeams extends Context.Tag("@avazal/ambient/IssueTeams")<
  IssueTeams,
  {
    readonly of: (
      organizationId: string
    ) => Effect.Effect<Option.Option<Teams>>;
  }
>() {}
