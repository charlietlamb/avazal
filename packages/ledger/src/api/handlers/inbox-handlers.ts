import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { InboxSettingsStore } from "../../inbox/inbox-settings";
import { InboxStore } from "../../inbox/inbox-store";
import { LedgerApi } from "../ledger-api";
import { askDetail } from "../services/ask-detail";
import { asViewer } from "../services/viewer-of";
import { pageWithin } from "../services/within-budget";

const DONE = {};

export const InboxLive = HttpApiBuilder.group(LedgerApi, "inbox", (handlers) =>
  Effect.map(
    Effect.all([InboxStore, InboxSettingsStore]),
    ([store, settings]) =>
      handlers
        .handle("settings", () => asViewer(settings.get))
        .handle("tune", ({ payload }) => asViewer(settings.set(payload)))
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
        .handle("get", ({ payload }) => askDetail(store, payload.ask))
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
