import { type KeyScope, ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Effect, Option, Schema } from "effect";
import { StoredPayload as Payload, type StoredPayload } from "../delivery";

const PayloadJson = Schema.parseJson(Payload);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, deliveryId: string) =>
  `ledger.deliveries:${orgId}:${deliveryId}`;

export const deliveryScope = (
  orgId: string,
  sourceId: string,
  target: string | undefined
): KeyScope => ledgerScope(orgId, sourceId, target);

export const sealPayload = (
  scope: KeyScope,
  orgId: string,
  deliveryId: string,
  payload: StoredPayload
) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.seal(
      scope,
      aadOf(orgId, deliveryId),
      encoder.encode(Schema.encodeSync(PayloadJson)(payload))
    )
  ).pipe(Effect.orDie);

export const openPayload = (
  orgId: string,
  deliveryId: string,
  sealed: Uint8Array
) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.open(aadOf(orgId, deliveryId), sealed)
  ).pipe(
    Effect.map((bytes) => decoder.decode(bytes)),
    Effect.flatMap(Schema.decode(PayloadJson)),
    Effect.map(Option.some),
    Effect.catchTag("KeyDestroyed", () => Effect.succeedNone),
    Effect.orDie
  );
