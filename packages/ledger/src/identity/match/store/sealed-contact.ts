import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Effect, Schema } from "effect";

export const Contact = Schema.Struct({
  emails: Schema.Array(Schema.String),
  names: Schema.Array(Schema.String),
  image: Schema.optional(Schema.String),
});
export type Contact = typeof Contact.Type;

export const NO_CONTACT: Contact = { emails: [], names: [] };

export type Sealing = Cipher | Keyring;

export const sealing = Effect.context<Sealing>();

const ContactJson = Schema.parseJson(Contact);
const SCOPE = "identity";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, actor: string) =>
  `ledger.actor_profiles:${orgId}:${actor}`;

export const sealContact = (orgId: string, actor: string, contact: Contact) =>
  Effect.gen(function* () {
    const scope = ledgerScope(orgId, SCOPE);
    yield* (yield* Keyring).create(scope);
    return yield* (yield* Cipher).seal(
      scope,
      aadOf(orgId, actor),
      encoder.encode(Schema.encodeSync(ContactJson)(contact))
    );
  }).pipe(Effect.orDie);

export const openContact = (orgId: string, actor: string, sealed: Uint8Array) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.open(aadOf(orgId, actor), sealed)
  ).pipe(
    Effect.flatMap((bytes) =>
      Schema.decode(ContactJson)(decoder.decode(bytes))
    ),
    Effect.orElseSucceed(() => NO_CONTACT)
  );
