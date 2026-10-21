import { Database } from "@avazal/db/client";
import type {
  ContactDetail,
  ContactPatch,
  ContactSummary,
} from "@avazal/schema/contacts";
import type { Session } from "@avazal/schema/mail";
import { Clock, Context, Effect, Layer, Option } from "effect";
import {
  contactDetail,
  listContacts,
  notifyContactsChanged,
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

export const ContactBookLive = Layer.effect(
  ContactBook,
  Effect.gen(function* () {
    const db = yield* Database;
    const traced =
      (name: string) =>
      <A>(owner: Session, effect: Effect.Effect<A>) =>
        effect.pipe(
          Effect.withSpan(`ContactBook.${name}`),
          Effect.annotateLogs({ userId: owner.userId })
        );
    return ContactBook.of({
      list: (owner) =>
        traced("list")(
          owner,
          Effect.promise(() => listContacts(db, owner, LIST_LIMIT))
        ),
      detail: (owner, contactId) =>
        traced("detail")(
          owner,
          Effect.gen(function* () {
            const now = new Date(yield* Clock.currentTimeMillis);
            const detail = yield* Effect.promise(() =>
              contactDetail(db, owner, contactId, now)
            );
            return Option.fromNullable(detail);
          })
        ),
      update: (owner, contactId, patch) =>
        traced("update")(
          owner,
          Effect.gen(function* () {
            const now = new Date(yield* Clock.currentTimeMillis);
            const updated = yield* Effect.promise(() =>
              updateContact(db, owner, contactId, patch, now)
            );
            if (updated) {
              yield* Effect.promise(() => notifyContactsChanged(db, owner));
            }
            return updated;
          })
        ),
    });
  })
);
