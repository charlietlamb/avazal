import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { OrganizationId } from "../../schema/ids";

export class LinkJobs extends Context.Tag("@avazal/ledger/LinkJobs")<
  LinkJobs,
  {
    readonly markDirty: (
      orgId: OrganizationId,
      subjects: readonly string[]
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
