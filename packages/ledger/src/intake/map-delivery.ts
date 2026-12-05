import { DateTime, Effect, Either, Option, Schema } from "effect";
import { LogicalId } from "../schema/ids";
import type {
  MappedEvent,
  SourceAdapterShape,
} from "../sources/source-adapter";
import type { AppendItem, DeliveryLease } from "../store/append-request";
import type { EventStore } from "../store/event-store";
import { DOOR_CHARGE, type IntakeRate } from "./intake-rate";
import type { Finished } from "./store/delivery-claims";
import type { Claimed, IntakeStore } from "./store/intake-store";
import type { SourceRecord } from "./store/source-record";

const parseBody = Schema.decodeUnknownEither(Schema.parseJson());

const finished = (
  state: Finished["state"],
  reason?: Finished["reason"]
): Finished => ({ state, reason, eventIds: [] });

const itemOf =
  (
    sourceId: string,
    basis: string,
    slots: ReadonlyMap<string, string>,
    delivery: DeliveryLease
  ) =>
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
      delivery,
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
    const mapping = mappingOf(row, source);
    const mapped = yield* adapter
      .map(
        {
          body: body.right,
          deliveryId: row.id,
          headers: payload.headers,
          receivedAt: DateTime.unsafeMake(row.received_at),
          sourceId: row.source_id,
        },
        { mapping }
      )
      .pipe(Effect.either);
    if (Either.isLeft(mapped)) {
      return finished("failed", "mapping");
    }
    const outputSlots = mapped.right.map(({ slot }) => slot);
    if (new Set(outputSlots).size !== outputSlots.length) {
      return finished("failed", "mapping");
    }
    const keylessSlots = mapped.right
      .filter(({ eventKey }) => eventKey === undefined)
      .map(({ slot }) => slot);
    const slots =
      keylessSlots.length === 0
        ? new Map<string, string>()
        : yield* store.slots(row.org_id, row.replay_of ?? row.id);
    const keyless = new Map(
      keylessSlots.map((slot) => [slot, slots.get(slot)])
    );
    const lease = { id: row.id, token: claimed.token };
    const items = mapped.right.map(
      itemOf(row.source_id, adapter.basis, slots, lease)
    );
    yield* charge(rate, row, items.length);
    yield* events.append(
      row.org_id,
      { sourceId: row.source_id, mode: "live", items },
      { keyless, lease, mapping, slots: outputSlots }
    );
    return;
  });
