import { trackProductActivity } from "@avazal/config/product-activity";
import { HttpApiBuilder, HttpServerRequest } from "@effect/platform";
import { Effect } from "effect";
import { InboxSettingsStore } from "../../inbox/inbox-settings";
import { InboxStore } from "../../inbox/inbox-store";
import { LedgerApi } from "../ledger-api";
import { askDetail } from "../services/ask-detail";
import { asViewer } from "../services/viewer-of";
import { pageWithin } from "../services/within-budget";

const DONE = {};
const trackUpdate = <E, R>(write: Effect.Effect<void, E, R>) =>
  write.pipe(
    Effect.tap(() =>
      Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
        trackProductActivity("inbox_updated", request)
      )
    ),
    Effect.as(DONE)
  );

export const InboxLive = HttpApiBuilder.group(LedgerApi, "inbox", (handlers) =>
  Effect.map(
    Effect.all([InboxStore, InboxSettingsStore]),
    ([store, settings]) =>
      handlers
        .handle("settings", () => asViewer(settings.get))
        .handle("tune", ({ payload }) => asViewer(settings.set(payload)))
        .handle("list", ({ payload }) =>
          asViewer(
            pageWithin(payload.limit, (limit) =>
              store.list({ ...payload, limit })
            )
          )
        )
        .handle("counts", () => asViewer(store.counts))
        .handle("get", ({ payload }) => askDetail(store, payload.ask))
        .handle("mark", ({ payload }) =>
          asViewer(store.mark(payload)).pipe(trackUpdate)
        )
        .handle("unmark", ({ payload }) =>
          asViewer(store.unmark(payload.ask)).pipe(trackUpdate)
        )
        .handle("seen", ({ payload }) =>
          asViewer(Effect.as(store.seen(payload.asks), DONE))
        )
  )
);
