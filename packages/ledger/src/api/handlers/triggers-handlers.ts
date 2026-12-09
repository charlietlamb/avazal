import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { triggerEvents } from "../../triggers/catalogue";
import { TriggerStore } from "../../triggers/trigger-store";
import { LedgerApi } from "../ledger-api";
import { asViewer } from "../services/viewer-of";

export const TriggersLive = HttpApiBuilder.group(
  LedgerApi,
  "triggers",
  (handlers) =>
    Effect.map(TriggerStore, (store) =>
      handlers
        .handle("events", () =>
          asViewer(store.gmailMailbox).pipe(
            Effect.catchTag("StoreUnavailable", () =>
              Effect.succeed(undefined)
            ),
            Effect.map((gmailMailbox) => ({
              items: triggerEvents(store.eventTriggers),
              semanticConditions: store.semanticConditions,
              ...(gmailMailbox === undefined ? {} : { gmailMailbox }),
            }))
          )
        )
        .handle("list", () =>
          asViewer(Effect.map(store.list, (items) => ({ items })))
        )
        .handle("channels", () =>
          asViewer(Effect.map(store.channels, (items) => ({ items })))
        )
        .handle("recordedChannels", () =>
          asViewer(Effect.map(store.recordedChannels, (items) => ({ items })))
        )
        .handle("organizationChannels", () =>
          asViewer(
            Effect.map(store.organizationChannels, (items) => ({ items }))
          )
        )
        .handle("get", ({ payload }) => asViewer(store.get(payload.id)))
        .handle("preview", ({ payload }) =>
          asViewer(store.preview(payload.when))
        )
        .handle("create", ({ payload }) => asViewer(store.create(payload)))
        .handle("update", ({ payload }) => asViewer(store.update(payload)))
        .handle("delete", ({ payload }) =>
          asViewer(Effect.as(store.remove(payload.id), payload))
        )
    )
);

export const RunsLive = HttpApiBuilder.group(LedgerApi, "runs", (handlers) =>
  Effect.map(TriggerStore, (store) =>
    handlers
      .handle("list", ({ payload }) =>
        asViewer(Effect.map(store.runs(payload), (items) => ({ items })))
      )
      .handle("retry", ({ payload }) => asViewer(store.retry(payload.id)))
  )
);
