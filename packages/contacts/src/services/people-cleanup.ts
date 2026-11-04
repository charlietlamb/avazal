import { Database } from "@avazal/db/client";
import { Transient } from "@avazal/google-sync/errors";
import type { MailAccountId } from "@avazal/mail/account";
import { Context, Effect, Layer } from "effect";
import { sealedRows } from "../repositories/interactions";
import {
  accountsWithPeople,
  deletePeople,
  peopleAddresses,
} from "../repositories/people";
import { ContactJobs } from "./contact-jobs";
import { ContactProjection } from "./contact-projection";

export interface PeopleCleanupShape {
  /* Contacts go first: the profiles are the only record of which contacts
     still carry People data, so a failed run must be able to start again. */
  readonly forget: (accountId: string) => Effect.Effect<void>;
  readonly sweep: () => Effect.Effect<number, Transient>;
}

export class PeopleCleanup extends Context.Tag(
  "@avazal/contacts/PeopleCleanup"
)<PeopleCleanup, PeopleCleanupShape>() {}

export const PeopleCleanupLive = Layer.effect(
  PeopleCleanup,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* sealedRows;
    const projection = yield* ContactProjection;
    const jobs = yield* ContactJobs;

    return PeopleCleanup.of({
      forget: (accountId) =>
        Effect.gen(function* () {
          const addresses = yield* peopleAddresses(db, sealed, accountId);
          yield* projection.forgetPeople(accountId, addresses);
          yield* Effect.promise(() => deletePeople(db, accountId));
          yield* Effect.logInfo("people data forgotten").pipe(
            Effect.annotateLogs({ addresses: addresses.length })
          );
        }).pipe(
          Effect.withSpan("PeopleCleanup.forget"),
          Effect.annotateLogs({ accountId })
        ),
      sweep: () =>
        Effect.gen(function* () {
          const accounts = yield* Effect.promise(() => accountsWithPeople(db));
          yield* Effect.forEach(
            accounts,
            (id) =>
              jobs.enqueue({
                _tag: "ForgetPeople",
                accountId: id as MailAccountId,
              }),
            { discard: true }
          ).pipe(
            Effect.mapError((error) => new Transient({ reason: error.reason }))
          );
          return accounts.length;
        }).pipe(Effect.withSpan("PeopleCleanup.sweep")),
    });
  })
);
