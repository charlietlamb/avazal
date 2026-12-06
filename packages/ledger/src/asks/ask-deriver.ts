import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { OrganizationId } from "../schema/ids";

export class AskDeriver extends Context.Tag("@avazal/ledger/AskDeriver")<
  AskDeriver,
  {
    readonly derive: (
      orgId: OrganizationId
    ) => Effect.Effect<number, StoreUnavailable>;
    readonly catchUp: Effect.Effect<void, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
