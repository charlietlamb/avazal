import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { type RateLimited, Transient } from "@avazal/google-sync/errors";
import {
  type SyncResource,
  SyncSignal,
  SyncState,
} from "@avazal/google-sync/sync-resource";
import { SyncRunner, SyncRunnerLive } from "@avazal/google-sync/sync-runner";
import type { MailAccountId } from "@avazal/mail/account";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import { hasCapability, scopesFor } from "@avazal/schema/deliverability";
import { Context, DateTime, Effect, Layer, Option } from "effect";
import { type PersonChange, personChange } from "../domain/people-merge";
import {
  applyPeople,
  dropPeople,
  PEOPLE_SOURCES,
  type PeopleAccount,
  type PeopleCursor,
  type PeopleSource,
  peopleAccount,
  peopleResource,
  saveCursor,
  syncingAccounts,
} from "../repositories/people";
import { ContactJobs } from "./contact-jobs";
import { ContactProjection } from "./contact-projection";
import {
  type PeopleError,
  type PeoplePage,
  PeopleProvider,
  type SyncTokenExpired,
} from "./google-people";

export type PeopleResource = SyncResource<
  PeopleCursor,
  readonly PersonChange[],
  PeopleError,
  SyncTokenExpired
>;

export interface PeopleSyncShape {
  /* Enqueues a People sync for every account holding the contacts grant;
     runs daily so sync tokens (7 day lifetime) stay fresh. */
  readonly refreshAll: () => Effect.Effect<number, Transient>;
  /* Enqueues a first People sync for granted accounts not yet synced. */
  readonly sweep: () => Effect.Effect<number, Transient>;
  readonly sync: (
    accountId: string
  ) => Effect.Effect<void, RateLimited | Transient>;
}

export class PeopleSync extends Context.Tag("@avazal/contacts/PeopleSync")<
  PeopleSync,
  PeopleSyncShape
>() {}

const CONTACT_SCOPES = new Set(scopesFor(["contacts"]));

const pageOf = (page: PeoplePage) => ({
  changes: page.people.map(personChange),
  cursor: Option.map(
    page.nextSyncToken,
    (syncToken): PeopleCursor => ({ syncToken })
  ),
  next: page.nextPageToken,
  size: page.people.length,
});

export const PeopleSyncLive = Layer.effect(
  PeopleSync,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const provider = yield* PeopleProvider;
    const runner = yield* SyncRunner;
    const projection = yield* ContactProjection;
    const mailboxes = yield* MailAccounts;
    const jobs = yield* ContactJobs;

    const signal = (accountId: string) => (event: SyncSignal) =>
      SyncSignal.$match(event, {
        Revoked: () =>
          Effect.flatMap(DateTime.nowAsDate, (at) =>
            mailboxes.applySignal(
              accountId as MailAccountId,
              { _tag: "AuthRevoked" },
              at
            )
          ).pipe(Effect.asVoid),
        Failed: ({ reason }) =>
          Effect.logWarning("people sync failed").pipe(
            Effect.annotateLogs({ accountId, reason })
          ),
        Succeeded: () => Effect.void,
      });

    const resourceFor = (
      account: PeopleAccount,
      source: PeopleSource
    ): PeopleResource => {
      const cursor = account.cursors.get(peopleResource(source));
      return {
        resource: peopleResource(source),
        state: Effect.succeed(
          Option.some(
            cursor ? SyncState.Live({ cursor }) : SyncState.NeverSynced()
          )
        ),
        full: (pageToken) =>
          provider
            .list(account.accountId, source, Option.none(), pageToken)
            .pipe(
              Effect.map(pageOf),
              Effect.catchTag("SyncTokenExpired", () =>
                Effect.dieMessage("full People listing reported 410")
              )
            ),
        incremental: ({ syncToken }, pageToken) =>
          Effect.map(
            provider.list(
              account.accountId,
              source,
              Option.some(syncToken),
              pageToken
            ),
            pageOf
          ),
        apply: ({ changes, cursor, reset }) =>
          Effect.gen(function* () {
            const at = yield* DateTime.nowAsDate;
            const stored = yield* applyPeople(
              db,
              sealed,
              account,
              source,
              { changes, reset },
              at
            );
            yield* projection.enrichFromPeople(
              account.accountId,
              stored.addresses,
              stored.linked
            );
            if (Option.isSome(cursor)) {
              yield* Effect.promise(() =>
                saveCursor(db, account, source, cursor.value, at)
              );
            }
          }),
        isCursorExpired: (error): error is SyncTokenExpired =>
          error._tag === "SyncTokenExpired",
        watch: Effect.void,
        stopWatch: Effect.void,
        signal: signal(account.accountId),
      };
    };

    /* Google refused the contacts scopes: forget the grant and every
       People-derived field, keeping the contacts themselves. */
    const revoke = (account: PeopleAccount) =>
      Effect.gen(function* () {
        const kept = (account.scope ?? "")
          .split(" ")
          .filter((scope) => scope !== "" && !CONTACT_SCOPES.has(scope))
          .join(" ");
        yield* mailboxes.recordGrant(account.accountId as MailAccountId, kept);
        const addresses = yield* dropPeople(db, sealed, account.accountId);
        yield* projection.enrichFromPeople(account.accountId, addresses, []);
        yield* Effect.logInfo("contacts grant revoked");
      });

    const enqueueFor = (withoutPeople: boolean) =>
      Effect.gen(function* () {
        const accounts = yield* Effect.promise(() =>
          syncingAccounts(db, withoutPeople)
        );
        const granted = accounts.filter((row) =>
          hasCapability(row.scope, "contacts")
        );
        const requestedAt = yield* DateTime.nowAsDate;
        yield* Effect.forEach(
          granted,
          ({ id }) =>
            jobs.enqueue({
              _tag: "SyncPeople",
              accountId: id as MailAccountId,
              requestedAt,
            }),
          { discard: true }
        ).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason }))
        );
        return granted.length;
      });

    return PeopleSync.of({
      sync: (accountId) =>
        Effect.gen(function* () {
          const account = yield* Effect.promise(() =>
            peopleAccount(db, accountId)
          );
          if (!(account?.active && hasCapability(account.scope, "contacts"))) {
            return;
          }
          yield* Effect.forEach(
            PEOPLE_SOURCES,
            /* People has no push channel, so each job is the primary sync. */
            (source) => runner.syncNow(resourceFor(account, source), "push"),
            { discard: true }
          ).pipe(Effect.catchTag("ContactsRevoked", () => revoke(account)));
        }).pipe(
          Effect.withSpan("PeopleSync.sync"),
          Effect.annotateLogs({ accountId })
        ),
      refreshAll: () =>
        enqueueFor(false).pipe(Effect.withSpan("PeopleSync.refreshAll")),
      sweep: () => enqueueFor(true).pipe(Effect.withSpan("PeopleSync.sweep")),
    });
  })
).pipe(Layer.provide(SyncRunnerLive));
