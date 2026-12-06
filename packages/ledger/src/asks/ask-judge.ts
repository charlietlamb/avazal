import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";

export class AskJudge extends Context.Tag("@avazal/ledger/AskJudge")<
  AskJudge,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
