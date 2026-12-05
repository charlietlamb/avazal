import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { OrganizationId } from "../schema/ids";

export class WorkDeriver extends Context.Tag("@avazal/ledger/WorkDeriver")<
  WorkDeriver,
  {
    readonly derive: (
      orgId: OrganizationId,
      after: number
    ) => Effect.Effect<number, StoreUnavailable>;
    readonly catchUp: Effect.Effect<void, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
