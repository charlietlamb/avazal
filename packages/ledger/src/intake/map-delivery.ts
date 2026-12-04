import { DateTime, Effect, Either, Option, Schema } from "effect";
import { LogicalId } from "../schema/ids";
import type {
  MappedEvent,
  SourceAdapterShape,
} from "../sources/source-adapter";
import type { AppendItem } from "../store/append-request";
import type { EventStore } from "../store/event-store";
import { DOOR_CHARGE, type IntakeRate } from "./intake-rate";
import type { Finished, Output } from "./store/delivery-claims";
import type { Claimed, IntakeStore } from "./store/intake-store";
import type { SourceRecord } from "./store/source-record";

const parseBody = Schema.decodeUnknownEither(Schema.parseJson());

const finished = (
  state: Finished["state"],
  reason?: Finished["reason"]
): Finished => ({ state, reason, eventIds: [] });

const itemOf =
  (sourceId: string, basis: string, slots: ReadonlyMap<string, string>) =>
  (mapped: MappedEvent): AppendItem => {
    const logicalId =
      mapped.eventKey === undefined
        ? slots.get(mapped.slot)
        : `${sourceId}:${mapped.eventKey}`;
    return {
      ...(logicalId === undefined
        ? {}
        : { logicalId: LogicalId.make(logicalId) }),
      ...(mapped.target === undefined ? {} : { target: mapped.target }),
      event: mapped.event,
      refTier: mapped.refTier,
      basis,
    };
  };

const mappingOf = (row: Claimed["row"], source: SourceRecord) =>
  row.batch_id === null ? source.mapping : (row.batch_mapping ?? undefined);

const charge = (
  rate: typeof IntakeRate.Service,
  row: Claimed["row"],
  events: number
) => {
  const owed = events - (row.batch_id === null ? DOOR_CHARGE : 0);
  return owed > 0 ? rate.take(row.org_id, owed) : Effect.void;
};

export interface MapContext {
  readonly adapter: SourceAdapterShape;
  readonly events: typeof EventStore.Service;
  readonly rate: typeof IntakeRate.Service;
  readonly source: SourceRecord;
  readonly store: typeof IntakeStore.Service;
}

export const mapDelivery = (
  { adapter, events, rate, source, store }: MapContext,
  claimed: Claimed
) =>
  Effect.gen(function* () {
    const { row } = claimed;
    if (!row.current) {
      return finished("done", "stale_generation");
    }
    if (Option.isNone(claimed.payload)) {
      return finished("done", "erased");
    }
    const payload = claimed.payload.value;
    const body = parseBody(payload.body);
    if (Either.isLeft(body)) {
      return finished("failed", "invalid_json");
    }
    const mapped = yield* adapter
      .map(
        {
          body: body.right,
          deliveryId: row.id,
          headers: payload.headers,
          receivedAt: DateTime.unsafeMake(row.received_at),
          sourceId: row.source_id,
        },
        { mapping: mappingOf(row, source) }
      )
      .pipe(Effect.either);
    if (Either.isLeft(mapped)) {
      return finished("failed", "mapping");
    }
    if (mapped.right.length === 0) {
      return finished("done");
    }
    const slots = yield* store.slots(row.org_id, row.replay_of ?? row.id);
    const items = mapped.right.map(itemOf(row.source_id, adapter.basis, slots));
    yield* charge(rate, row, items.length);
    const results = yield* events.append(row.org_id, {
      sourceId: row.source_id,
      mode: row.batch_id === null ? "live" : "replay",
      items,
    });
    const outputs = results.flatMap((result, index): Output[] =>
      result._tag === "rejected"
        ? []
        : [
            {
              slot: mapped.right[index]?.slot ?? "",
              logicalId: result.event.logicalId,
              eventId: result.event.id,
            },
          ]
    );
    yield* store.record(row.org_id, row.id, outputs);
    const rejection = results.find((result) => result._tag === "rejected");
    return {
      state: "done",
      reason: rejection?._tag === "rejected" ? rejection.reason : undefined,
      eventIds: outputs.map((output) => output.eventId),
    } satisfies Finished;
  });
