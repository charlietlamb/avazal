import type { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import type {
  ContactDetail,
  ContactPatch,
  ContactSummary,
} from "@avazal/schema/contacts";
import type { Session } from "@avazal/schema/mail";
import { Context, DateTime, Effect, Layer, Option } from "effect";
import {
  contactDetail,
  listContacts,
  notifyContactsChanged,
  openContactDetail,
  updateContact,
} from "../repositories/contact-book";

const LIST_LIMIT = 50;

export interface ContactBookShape {
  readonly detail: (
    owner: Session,
    contactId: string
  ) => Effect.Effect<Option.Option<ContactDetail>>;
  readonly list: (owner: Session) => Effect.Effect<readonly ContactSummary[]>;
  readonly update: (
    owner: Session,
    contactId: string,
    patch: ContactPatch
  ) => Effect.Effect<boolean>;
}

export class ContactBook extends Context.Tag("@avazal/contacts/ContactBook")<
  ContactBook,
  ContactBookShape
>() {}

export const ContactBookLive: Layer.Layer<
  ContactBook,
  never,
  Database | Keyring
> = Layer.effect(
  ContactBook,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(mailScope);
    const traced =
      (name: string, owner: Session) =>
      <A>(effect: Effect.Effect<A>) =>
        effect.pipe(
          Effect.withSpan(`ContactBook.${name}`),
          Effect.annotateLogs({ userId: owner.userId })
        );
    return ContactBook.of({
      list: (owner) =>
        Effect.promise(() => listContacts(db, owner, LIST_LIMIT)).pipe(
          traced("list", owner)
        ),
      detail: (owner, contactId) =>
        Effect.gen(function* () {
          const now = yield* DateTime.nowAsDate;
          const stored = yield* Effect.promise(() =>
            contactDetail(db, owner, contactId, now)
          );
          if (stored === undefined) {
            return Option.none();
          }
          const keys = yield* keyring.many(
            stored.threads.map((thread) => thread.accountId)
          );
          return Option.some(openContactDetail(keys, stored));
        }).pipe(traced("detail", owner)),
      update: (owner, contactId, patch) =>
        Effect.gen(function* () {
          const now = yield* DateTime.nowAsDate;
          const updated = yield* Effect.promise(() =>
            updateContact(db, owner, contactId, patch, now)
          );
          if (updated) {
            yield* Effect.promise(() => notifyContactsChanged(db, owner));
          }
          return updated;
        }).pipe(traced("update", owner)),
    });
  })
);
