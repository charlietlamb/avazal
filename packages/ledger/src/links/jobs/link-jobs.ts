import { Context, type Effect, Schema } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { OrganizationId } from "../../schema/ids";

export class ThreadTooLarge extends Schema.TaggedError<ThreadTooLarge>()(
  "ThreadTooLarge",
  { max: Schema.Number, hint: Schema.String }
) {}

export class LinkJobs extends Context.Tag("@avazal/ledger/LinkJobs")<
  LinkJobs,
  {
    readonly markDirty: (
      orgId: OrganizationId,
      subjects: readonly string[]
    ) => Effect.Effect<void, StoreUnavailable | ThreadTooLarge>;
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
