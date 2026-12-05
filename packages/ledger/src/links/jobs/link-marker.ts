import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../../schema/errors";

export class LinkMarker extends Context.Tag("@avazal/ledger/LinkMarker")<
  LinkMarker,
  {
    readonly catchUp: Effect.Effect<void, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}
