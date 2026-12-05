import { HttpApiSchema } from "@effect/platform";
import { Context, type Effect, type Option, Schema } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";

export const BACKFILL_DEPTHS = [0, 7, 30, 90] as const;
export const DEFAULT_BACKFILL_DAYS = 7;

export const Role = Schema.Literal("admin", "member");
export type Role = typeof Role.Type;

export interface Actor {
  readonly label: string;
  readonly role: Role;
  readonly userId: string;
}

export class ChooseForbidden extends Schema.TaggedError<ChooseForbidden>()(
  "ChooseForbidden",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class NotChoosable extends Schema.TaggedError<NotChoosable>()(
  "NotChoosable",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class InstallMissing extends Schema.TaggedError<InstallMissing>()(
  "InstallMissing",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export const mayChoose = (membersMayChoose: boolean, actor: Actor) =>
  membersMayChoose || actor.role === "admin";

export class SlackActors extends Context.Tag("@avazal/ledger/SlackActors")<
  SlackActors,
  {
    readonly fromSlack: (
      orgId: string,
      sourceId: string,
      slackUserId: string
    ) => Effect.Effect<Option.Option<Actor>, StoreUnavailable>;
    readonly fromUser: (
      orgId: string,
      userId: string
    ) => Effect.Effect<Option.Option<Actor>>;
  }
>() {}
