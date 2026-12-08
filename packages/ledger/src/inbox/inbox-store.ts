import { Context, type Effect } from "effect";
import type {
  AskNotFound,
  CursorRejected,
  StoreUnavailable,
} from "../schema/errors";
import type { AskId } from "../schema/ids";
import type { InboxDetail } from "../schema/inbox-get";
import type {
  InboxCounts,
  InboxListed,
  InboxQuery,
} from "../schema/inbox-list";
import type { InboxMarkInput } from "../schema/inbox-mark";
import type { Viewer } from "../store/viewer";

export class InboxStore extends Context.Tag("@avazal/ledger/InboxStore")<
  InboxStore,
  {
    readonly list: (
      query: InboxQuery
    ) => Effect.Effect<InboxListed, StoreUnavailable | CursorRejected, Viewer>;
    readonly counts: Effect.Effect<InboxCounts, StoreUnavailable, Viewer>;
    readonly get: (
      ask: AskId
    ) => Effect.Effect<InboxDetail, StoreUnavailable | AskNotFound, Viewer>;
    readonly mark: (
      input: InboxMarkInput
    ) => Effect.Effect<void, StoreUnavailable | AskNotFound, Viewer>;
    readonly unmark: (
      ask: AskId
    ) => Effect.Effect<void, StoreUnavailable | AskNotFound, Viewer>;
    readonly seen: (
      asks: readonly AskId[]
    ) => Effect.Effect<void, StoreUnavailable, Viewer>;
  }
>() {}
