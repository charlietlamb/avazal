import { Clock, Effect, Either, Option, Redacted, Schema } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import {
  DeliveryTooLarge,
  SignatureRejected,
} from "../../../intake/intake-errors";
import { IntakeLimits } from "../../../intake/intake-limits";
import { DOOR_CHARGE, IntakeRate } from "../../../intake/intake-rate";
import { linear } from "../../../intake/schemes/linear";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import { IntakeStore } from "../../../intake/store/intake-store";
import { LINEAR_MAPPERS } from "../linear-mappers";
import { linearBinding, revokeLinear } from "./linear-connections";

const Payload = Schema.parseJson(
  Schema.Struct({
    type: Schema.String,
    action: Schema.String,
    organizationId: Schema.String,
  })
);
const decode = Schema.decodeUnknownOption(Payload);
const decoder = new TextDecoder();

const verify = (
  raw: RawDelivery,
  deliveryBytes: number,
  secret: Redacted.Redacted<string>,
  now: number
) =>
  Effect.gen(function* () {
    if (raw.body.byteLength > deliveryBytes) {
      return yield* new DeliveryTooLarge({ limitBytes: deliveryBytes });
    }
    const result = linear(raw, [Redacted.value(secret)], now);
    if (Either.isLeft(result)) {
      return yield* new SignatureRejected({ reason: result.left });
    }
    return result.right.deliveryKey;
  });

export const makeLinearDoor = (secret: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const intake = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const { deliveryBytes } = yield* IntakeLimits;
    return (raw: RawDelivery) =>
      Effect.gen(function* () {
        const deliveryKey = yield* verify(
          raw,
          deliveryBytes,
          secret,
          yield* Clock.currentTimeMillis
        );
        const body = decoder.decode(raw.body);
        const data = decode(body);
        if (Option.isNone(data)) {
          return;
        }
        const { type, action, organizationId } = data.value;
        if (type === "OAuthApp" && action === "revoked") {
          yield* revokeLinear(db, organizationId);
          return;
        }
        if (!LINEAR_MAPPERS.has(type)) {
          return;
        }
        const binding = yield* linearBinding(db, organizationId);
        if (Option.isNone(binding)) {
          return;
        }
        const { org_id, source_id } = binding.value;
        yield* rate.take(org_id, DOOR_CHARGE);
        return yield* intake.store(org_id, {
          sourceId: source_id,
          deliveryKey,
          payload: {
            body,
            headers: {
              "linear-event": type,
              "linear-delivery": deliveryKey,
            },
          },
        });
      }).pipe(Effect.withSpan("LinearDoor.receive"));
  });
