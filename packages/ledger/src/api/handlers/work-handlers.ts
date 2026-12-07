import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { EventStore } from "../../store/event-store";
import { LedgerApi } from "../ledger-api";
import { asViewer } from "../services/viewer-of";
import {
  edgesWithin,
  firstWithin,
  pageWithin,
  trimmed,
} from "../services/within-budget";

const EARLIER_EVENTS = "pass skip: 1 to read the earlier events in order.";

const LATER_EVENTS = "raise skip by the events returned to read on.";

const budgetOf = (skip: number | undefined) =>
  skip === undefined
    ? { take: edgesWithin, rest: EARLIER_EVENTS }
    : { take: firstWithin, rest: LATER_EVENTS };

export const WorkLive = HttpApiBuilder.group(LedgerApi, "work", (handlers) =>
  Effect.map(EventStore, (store) =>
    handlers
      .handle("get", ({ payload }) =>
        asViewer(
          Effect.map(store.work(payload), (view) => {
            const { take, rest } = budgetOf(payload.skip);
            return take(
              view.events.map(trimmed),
              (events) => ({ ...view, events }),
              rest
            );
          })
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
