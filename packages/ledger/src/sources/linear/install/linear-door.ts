import { Effect, Option, type Redacted, Schema } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { makeDeliveryGuard } from "../../../intake/delivery-guard";
import { DOOR_CHARGE, IntakeRate } from "../../../intake/intake-rate";
import { linear } from "../../../intake/schemes/linear";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import { IntakeStore } from "../../../intake/store/intake-store";
import { LINEAR_MAPPERS } from "../linear-mappers";
import { revokeLinear } from "./linear-connections";
import { linearTarget, type TeamScope } from "./linear-teams";

const Loose = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.optional(Schema.NullOr(schema));
const Keyed = Schema.Struct({
  teamId: Loose(Schema.String),
  identifier: Loose(Schema.String),
});
const Payload = Schema.parseJson(
  Schema.Struct({
    type: Schema.String,
    action: Schema.String,
    organizationId: Schema.String,
    data: Loose(
      Schema.Struct({
        ...Keyed.fields,
        teamIds: Loose(Schema.Array(Schema.String)),
        team: Loose(Schema.Struct({ key: Schema.String })),
        issue: Loose(Keyed),
      })
    ),
  })
);

const keyOf = (identifier: string | null | undefined) =>
  identifier?.split("-")[0];

const scopeOf = (data: (typeof Payload.Type)["data"]): TeamScope => ({
  teamIds: [data?.teamId, data?.issue?.teamId, ...(data?.teamIds ?? [])].filter(
    (id): id is string => typeof id === "string"
  ),
  keys: [
    keyOf(data?.identifier),
    keyOf(data?.issue?.identifier),
    data?.team?.key,
  ].filter((key): key is string => typeof key === "string"),
});
const decode = Schema.decodeUnknownOption(Payload);
const decoder = new TextDecoder();

export const makeLinearDoor = (secret: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const intake = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const guard = yield* makeDeliveryGuard;
    return (raw: RawDelivery) =>
      Effect.gen(function* () {
        yield* guard.sized(raw);
        const deliveryKey = yield* guard.signed(raw, linear, [secret]);
        const body = decoder.decode(raw.body);
        const data = decode(body);
        if (Option.isNone(data)) {
          return;
        }
        const { type, action, organizationId } = data.value;
        const scope = scopeOf(data.value.data);
        if (type === "OAuthApp" && action === "revoked") {
          yield* revokeLinear(db, organizationId);
          return;
        }
        if (!LINEAR_MAPPERS.has(type)) {
          return;
        }
        const binding = yield* linearTarget(db, organizationId, scope);
        if (Option.isNone(binding)) {
          return;
        }
        const { org_id, source_id, team_id } = binding.value;
        yield* rate.take(org_id, DOOR_CHARGE);
        return yield* intake.store(org_id, {
          sourceId: source_id,
          target: team_id,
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
