import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { EventStore } from "../../store/event-store";
import { LedgerApi } from "../ledger-api";
import { asViewer } from "../services/viewer-of";
import { pageWithin } from "../services/within-budget";
import { workWithin } from "../services/work-budget";

export const WorkLive = HttpApiBuilder.group(LedgerApi, "work", (handlers) =>
  Effect.map(EventStore, (store) =>
    handlers
      .handle("get", ({ payload }) =>
        asViewer(
          Effect.map(store.work(payload), (view) =>
            workWithin(view, payload.skip)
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
