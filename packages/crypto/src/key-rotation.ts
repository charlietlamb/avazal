import { Database } from "@avazal/db/client";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { DataKeyId } from "./data-key-id";
import type { KeyDestroyed, KeyUnavailable } from "./errors";
import { Keyring } from "./keyring";
import { type OldKey, planRotation, RotationStep } from "./rotation-plan";
import { KeyScope } from "./scope";
import type { ScopeKeys } from "./scope-keys";
import { holdsScope, type SealedRegistry } from "./sealed-registry";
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
      const db = yield* Database;

      const tablesOf = (scope: KeyScope) =>
        registry.tables.filter((spec) => holdsScope(spec.scope[1], scope));

      const reseal = (ticket: RotationTicket, keys: ScopeKeys, limit: number) =>
        Effect.promise(async () => {
          let resealed = 0;
          for (const spec of tablesOf(ticket.scope)) {
            let batch = -1;
            while (batch !== 0 && resealed < limit) {
              batch = await resealBatch(
                db,
                spec,
                keys,
                ticket.keyId,
                limit - resealed
              );
              resealed += batch;
            }
          }
          return resealed;
        });

      const referenced = (ticket: RotationTicket) =>
        Effect.promise(async () => {
          for (const spec of tablesOf(ticket.scope)) {
            if (await referencesKey(db, spec, ticket.scope, ticket.keyId)) {
              return true;
            }
          }
          return false;
        });

      const oldKeyOf = (ticket: RotationTicket, keys: ScopeKeys, now: Date) =>
        Effect.gen(function* () {
          if (keys.current.id === ticket.keyId) {
            const current: OldKey = { _tag: "Current" };
            return current;
          }
          const retired = (yield* keyring.retiredBy(now)).find(
            (key) => key.id === ticket.keyId
          );
          const live = keys.live.some((key) => key.id === ticket.keyId);
          const old: OldKey =
            retired === undefined || !live
              ? { _tag: "Gone" }
              : { _tag: "Retired", retiredAt: retired.retiredAt };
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
            retained: registry.blobs.some((blob) =>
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
