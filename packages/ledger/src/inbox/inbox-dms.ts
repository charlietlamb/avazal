import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";

export class InboxDms extends Context.Tag("@avazal/ledger/InboxDms")<
  InboxDms,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
