import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { EventStore } from "../../store/event-store";
import { LedgerApi } from "../ledger-api";
import { asViewer } from "../services/viewer-of";
import { latestWithin, pageWithin, trimmed } from "../services/within-budget";

const OLDER_EVENTS =
  "search older events with events.search on a member subject.";

export const WorkLive = HttpApiBuilder.group(LedgerApi, "work", (handlers) =>
  Effect.map(EventStore, (store) =>
    handlers
      .handle("get", ({ payload }) =>
        asViewer(
          Effect.map(store.work(payload), (view) =>
            latestWithin(
              view.events.map(trimmed),
              (events) => ({ ...view, events }),
              OLDER_EVENTS
            )
          )
        )
      )
      .handle("list", ({ payload }) =>
        asViewer(
          pageWithin(payload.limit, (limit) =>
            store.workList({ ...payload, limit })
          )
        )
      )
  )
);
