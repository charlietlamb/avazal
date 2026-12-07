import { Context, type Effect } from "effect";
import type { NoteUnread, StoreUnavailable } from "../schema/errors";
import type {
  InboxSettings,
  InboxSettingsInput,
} from "../schema/inbox-settings";
import type { Viewer } from "../store/viewer";

export class InboxSettingsStore extends Context.Tag(
  "@avazal/ledger/InboxSettingsStore"
)<
  InboxSettingsStore,
  {
    readonly get: Effect.Effect<InboxSettings, StoreUnavailable, Viewer>;
    readonly set: (
      input: InboxSettingsInput
    ) => Effect.Effect<InboxSettings, StoreUnavailable | NoteUnread, Viewer>;
  }
>() {}
