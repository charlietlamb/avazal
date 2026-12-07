import { Effect } from "effect";
import type { InboxStore } from "../../inbox/inbox-store";
import type { AskId } from "../../schema/ids";
import { asViewer } from "./viewer-of";
import { firstWithin, trimmed } from "./within-budget";

const OLDER_EVENTS = "open the thread in its source for the rest.";

export const askDetail = (store: InboxStore["Type"], ask: AskId) =>
  asViewer(
    Effect.map(store.get(ask), (detail) =>
      firstWithin(
        detail.thread.map(trimmed),
        (thread) => ({ ...detail, thread }),
        OLDER_EVENTS
      )
    )
  );
