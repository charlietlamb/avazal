import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { EventStore } from "../../store/event-store";
import { LedgerApi } from "../ledger-api";
import { asViewer } from "../services/viewer-of";
import { pageWithin, trimmed, trimmedOne } from "../services/within-budget";

export const EventsLive = HttpApiBuilder.group(
  LedgerApi,
  "events",
  (handlers) =>
    Effect.map(EventStore, (store) =>
      handlers
        .handle("search", ({ payload }) =>
          asViewer(
            pageWithin(payload.limit, (limit) =>
              Effect.map(store.search({ ...payload, limit }), (page) => ({
                ...page,
                items: page.items.map(trimmed),
              }))
            )
          )
        )
        .handle("tail", ({ payload }) =>
          asViewer(
            pageWithin(payload.limit, (limit) =>
              Effect.map(
                store.tailAfter(
                  payload.afterSeq,
                  limit,
                  payload.format,
                  payload
                ),
                (page) => ({ ...page, items: page.items.map(trimmed) })
              )
            )
          )
        )
        .handle("watch", ({ payload }) =>
          asViewer(
            Effect.map(
              store.watch(payload.afterSeq, payload.waitMs),
              (seq) => ({
                seq,
              })
            )
          )
        )
        .handle("get", ({ payload }) =>
          asViewer(Effect.map(store.event(payload), trimmedOne))
        )
    )
);

export const TimelineLive = HttpApiBuilder.group(
  LedgerApi,
  "timeline",
  (handlers) =>
    Effect.map(EventStore, (store) =>
      handlers.handle("get", ({ payload }) =>
        asViewer(
          pageWithin(payload.limit, (limit) =>
            Effect.map(store.timeline({ ...payload, limit }), (page) => ({
              ...page,
              items: page.items.map((group) => ({
                ...group,
                latest: trimmed(group.latest),
              })),
            }))
          )
        )
      )
    )
);
