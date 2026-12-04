import { Context, Effect, Layer } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type {
  EventsWriteRequest,
  EventsWriteResult,
} from "../schema/events-write";
import type { OrganizationId, SourceId } from "../schema/ids";
import { EventStore } from "../store/event-store";
import type { RateLimited } from "./intake-errors";
import { IntakeRate } from "./intake-rate";

const WRITER_BASIS = "writer";

export class EventsWrite extends Context.Tag("@avazal/ledger/EventsWrite")<
  EventsWrite,
  {
    readonly write: (
      orgId: OrganizationId,
      sourceId: SourceId,
      request: EventsWriteRequest
    ) => Effect.Effect<EventsWriteResult, RateLimited | StoreUnavailable>;
  }
>() {}

export const EventsWriteLive = Layer.effect(
  EventsWrite,
  Effect.gen(function* () {
    const store = yield* EventStore;
    const rate = yield* IntakeRate;

    return EventsWrite.of({
      write: (orgId, sourceId, request) =>
        rate.take(orgId, request.events.length).pipe(
          Effect.zipRight(
            store.append(orgId, {
              sourceId,
              mode: "live",
              items: request.events.map((event) => ({
                event,
                refTier: "asserted",
                basis: WRITER_BASIS,
              })),
            })
          ),
          Effect.map((items) => ({ items })),
          Effect.annotateLogs({ sourceId }),
          Effect.withSpan("EventsWrite.write", { attributes: { orgId } })
        ),
    });
  })
);
