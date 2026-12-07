import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { InboxStore } from "../../inbox/inbox-store";
import { LedgerApi } from "../ledger-api";
import { asViewer } from "../services/viewer-of";
import { firstWithin, pageWithin, trimmed } from "../services/within-budget";

const DONE = {};

const OLDER_EVENTS = "open the thread in its source for the rest.";

export const InboxLive = HttpApiBuilder.group(LedgerApi, "inbox", (handlers) =>
  Effect.map(InboxStore, (store) =>
    handlers
      .handle("list", ({ payload }) =>
        asViewer(
          Effect.zipWith(
            pageWithin(payload.limit, (limit) =>
              store.list({ ...payload, limit })
            ),
            store.counts,
            (page, counts) => ({ ...page, counts }),
            { concurrent: true }
          )
        )
      )
      .handle("counts", () => asViewer(store.counts))
      .handle("get", ({ payload }) =>
        asViewer(
          Effect.map(store.get(payload.ask), (detail) =>
            firstWithin(
              detail.thread.map(trimmed),
              (thread) => ({ ...detail, thread }),
              OLDER_EVENTS
            )
          )
        )
      )
      .handle("mark", ({ payload }) =>
        asViewer(Effect.as(store.mark(payload), DONE))
      )
      .handle("unmark", ({ payload }) =>
        asViewer(Effect.as(store.unmark(payload.ask), DONE))
      )
      .handle("seen", ({ payload }) =>
        asViewer(Effect.as(store.seen(payload.asks), DONE))
      )
  )
);
