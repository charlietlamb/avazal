import { Database } from "@avazal/db/client";
import type { EventThread } from "@avazal/schema/calendar/api";
import type {
  ContactDetail,
  ContactPatch,
  ContactSummary,
} from "@avazal/schema/contacts/contacts";
import type { Session } from "@avazal/schema/principal";
import { Context, DateTime, Effect, Layer, type Option } from "effect";
import {
  contactDetails,
  latestThreads,
} from "../repositories/contacts/contact-detail";
import {
  ContactDirectory,
  ContactDirectoryLive,
} from "../repositories/contacts/contact-directory";
import { contactList } from "../repositories/contacts/contact-summaries";
import {
  contactUpdates,
  notifyContactsChanged,
} from "../repositories/contacts/contact-updates";

const LIST_LIMIT = 100;

export interface ContactBookShape {
  readonly detail: (
    owner: Session,
    contactId: string
  ) => Effect.Effect<Option.Option<ContactDetail>>;
  readonly latestThread: (
    owner: Session,
    emails: readonly string[]
  ) => Effect.Effect<Option.Option<EventThread>>;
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
    const detailOf = yield* contactDetails;
    const listOf = yield* contactList;
    const updateOf = yield* contactUpdates;
    const latestOf = yield* latestThreads;
    const directory = yield* ContactDirectory;
    const traced =
      (name: string, owner: Session) =>
      <A>(effect: Effect.Effect<A>) =>
        effect.pipe(
          Effect.withSpan(`ContactBook.${name}`),
          Effect.annotateLogs({ userId: owner.userId })
        );
    return ContactBook.of({
      list: (owner) => listOf(owner, LIST_LIMIT).pipe(traced("list", owner)),
      latestThread: (owner, emails) =>
        latestOf(owner, emails).pipe(traced("latestThread", owner)),
      detail: (owner, contactId) =>
        DateTime.nowAsDate.pipe(
          Effect.flatMap((now) => detailOf(owner, contactId, now)),
          traced("detail", owner)
        ),
      update: (owner, contactId, patch) =>
        Effect.gen(function* () {
          const now = yield* DateTime.nowAsDate;
          const updated = yield* updateOf(owner, contactId, patch, now);
          if (updated) {
            yield* directory.invalidate(owner);
            yield* Effect.promise(() => notifyContactsChanged(db, owner));
          }
          return updated;
        }).pipe(traced("update", owner)),
    });
  })
).pipe(Layer.provide(ContactDirectoryLive));
