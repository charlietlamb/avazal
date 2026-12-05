import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { Usage } from "../../schema/usage";

export class UsageStore extends Context.Tag("@avazal/ledger/UsageStore")<
  UsageStore,
  {
    readonly get: (orgId: string) => Effect.Effect<Usage, StoreUnavailable>;
  }
>() {}
