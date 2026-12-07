import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Effect, Schema } from "effect";
import { LedgerTriggerDraft } from "../../schema/trigger";

const SpecJson = Schema.parseJson(LedgerTriggerDraft);
const SCOPE = "triggers";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, triggerId: string) =>
  `ledger.triggers:${orgId}:${triggerId}`;

export const sealSpec = (
  orgId: string,
  triggerId: string,
  draft: LedgerTriggerDraft
) =>
  Effect.gen(function* () {
    const scope = ledgerScope(orgId, SCOPE);
    yield* (yield* Keyring).create(scope);
    return yield* (yield* Cipher).seal(
      scope,
      aadOf(orgId, triggerId),
      encoder.encode(Schema.encodeSync(SpecJson)(draft))
    );
  }).pipe(Effect.orDie);

export const openSpec = (
  orgId: string,
  triggerId: string,
  sealed: Uint8Array
) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.open(aadOf(orgId, triggerId), sealed)
  ).pipe(
    Effect.flatMap((bytes) => Schema.decode(SpecJson)(decoder.decode(bytes))),
    Effect.option
  );
