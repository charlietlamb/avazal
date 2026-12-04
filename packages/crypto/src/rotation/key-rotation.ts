import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import type { KeyDestroyed, KeyUnavailable } from "../errors";
import { DataKeyId } from "../keys/data-keys/data-key-id";
import { Keyring } from "../keys/keyring";
import { isLedgerScope, KeyScope } from "../scopes/scope";
import type { ScopeKeys } from "../scopes/scope-keys";
import { holdsScope, type SealedRegistry } from "../sealing/sealed-registry";
import type { AnySealedTable } from "../sealing/sealed-table";
import { type OldKey, planRotation, RotationStep } from "./rotation-plan";
import { SealedDatabase } from "./sealed-database";
import { referencesKey, resealBatch } from "./table-reseal";

export const RotationTicket = Schema.Struct({
  scope: KeyScope,
  keyId: DataKeyId,
});
export type RotationTicket = typeof RotationTicket.Type;

export interface KeyRotationShape {
  readonly pending: (
    retiredBy: Date
  ) => Effect.Effect<readonly RotationTicket[]>;
  readonly start: (
    scope: KeyScope
  ) => Effect.Effect<RotationTicket, KeyDestroyed | KeyUnavailable>;
  readonly step: (
    ticket: RotationTicket,
    limit: number
  ) => Effect.Effect<RotationStep, KeyUnavailable>;
}

export class KeyRotation extends Context.Tag("@avazal/crypto/KeyRotation")<
  KeyRotation,
  KeyRotationShape
>() {}

export const KeyRotationLive = (registry: SealedRegistry) =>
  Layer.effect(
    KeyRotation,
    Effect.gen(function* () {
      const keyring = yield* Keyring;
      const db = yield* SealedDatabase;

      const tablesOf = (scope: KeyScope) =>
        registry.tables.filter((spec) => holdsScope(spec.scope[1], scope));

      const resealTable = (
        spec: AnySealedTable,
        ticket: RotationTicket,
        keys: ScopeKeys,
        budget: { readonly limit: number; readonly resealed: number }
      ) =>
        Effect.iterate(
          { resealed: budget.resealed, batch: -1 },
          {
            while: ({ resealed, batch }) =>
              batch !== 0 && resealed < budget.limit,
            body: ({ resealed }) =>
              resealBatch(
                db,
                spec,
                keys,
                ticket.keyId,
                budget.limit - resealed
              ).pipe(
                Effect.map((batch) => ({ resealed: resealed + batch, batch }))
              ),
          }
        ).pipe(
          Effect.map(({ resealed }) => resealed),
          Effect.annotateLogs({ table: spec.name })
        );

      const reseal = (ticket: RotationTicket, keys: ScopeKeys, limit: number) =>
        Effect.reduce(tablesOf(ticket.scope), 0, (resealed, spec) =>
          resealTable(spec, ticket, keys, { limit, resealed })
        );

      const referenced = (ticket: RotationTicket) =>
        Effect.exists(tablesOf(ticket.scope), (spec) =>
          referencesKey(db, spec, ticket.scope, ticket.keyId).pipe(
            Effect.annotateLogs({ table: spec.name })
          )
        );

      const oldKeyOf = (ticket: RotationTicket, keys: ScopeKeys, now: Date) =>
        Effect.gen(function* () {
          if (keys.current.id === ticket.keyId) {
            const current: OldKey = { _tag: "Current" };
            return current;
          }
          const retired = Option.filter(
            yield* keyring.retiredKey(ticket.keyId),
            (key) => key.retiredAt <= now
          );
          const live = keys.live.some((key) => key.id === ticket.keyId);
          const old: OldKey =
            Option.isNone(retired) || !live
              ? { _tag: "Gone" }
              : { _tag: "Retired", retiredAt: retired.value.retiredAt };
          return old;
        });

      const stepWith = (
        ticket: RotationTicket,
        keys: ScopeKeys,
        limit: number
      ) =>
        Effect.gen(function* () {
          const now = new Date(yield* Clock.currentTimeMillis);
          const key = yield* oldKeyOf(ticket, keys, now);
          const resealed =
            key._tag === "Retired" ? yield* reseal(ticket, keys, limit) : 0;
          const plan = planRotation({
            key,
            now,
            resealed,
            referenced: resealed === 0 && (yield* referenced(ticket)),
            retained:
              isLedgerScope(ticket.scope) ||
              registry.blobs.some((blob) =>
                holdsScope(blob.scope, ticket.scope)
              ),
          });
          if (plan._tag === "Report") {
            return plan.step;
          }
          yield* keyring.destroyKey(ticket.keyId);
          yield* Effect.logInfo("retired data key destroyed");
          return RotationStep.Finished({ outcome: "destroyed" });
        });

      const step = (ticket: RotationTicket, limit: number) =>
        keyring.forScope(ticket.scope).pipe(
          Effect.flatMap((keys) => stepWith(ticket, keys, limit)),
          Effect.catchTag("KeyDestroyed", () =>
            Effect.succeed(RotationStep.Finished({ outcome: "destroyed" }))
          ),
          Effect.withSpan("KeyRotation.step"),
          Effect.annotateLogs({ scope: ticket.scope, keyId: ticket.keyId })
        );

      const start = (scope: KeyScope) =>
        Effect.gen(function* () {
          const before = yield* keyring.forScope(scope);
          yield* keyring.rotate(scope);
          const ticket: RotationTicket = { scope, keyId: before.current.id };
          return ticket;
        }).pipe(
          Effect.withSpan("KeyRotation.start"),
          Effect.annotateLogs({ scope })
        );

      const pending = (retiredBy: Date) =>
        Effect.map(keyring.retiredBy(retiredBy), (keys) =>
          keys.map(
            (key): RotationTicket => ({ scope: key.scope, keyId: key.id })
          )
        ).pipe(Effect.withSpan("KeyRotation.pending"));

      return KeyRotation.of({ start, step, pending });
    })
  );
