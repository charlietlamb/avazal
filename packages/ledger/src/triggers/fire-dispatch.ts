import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";

export class FireDispatch extends Context.Tag("@avazal/ledger/FireDispatch")<
  FireDispatch,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
