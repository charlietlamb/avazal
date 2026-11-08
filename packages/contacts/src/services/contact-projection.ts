import { Database } from "@avazal/db/client";
import { ContactId } from "@avazal/schema/contacts/contacts";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { Context, DateTime, Effect, Layer, Option, Stream } from "effect";
import {
  deriveContact,
  hasEvidence,
  isEligible,
} from "../domain/derive-contact";
import { meetingInteractions, threadInteractions } from "../domain/interaction";
import { notifyContactsChanged } from "../repositories/contacts/contact-updates";
import {
  contactAddresses,
  contactsByAddress,
  deleteContactsWithoutEvidence,
  insertContacts,
  mergeContacts,
  pastNextMeetings,
  removeContactEmails,
  updateDerived,
} from "../repositories/contacts/contacts";
import { accountHasHistory, historyOf } from "../repositories/history";
import {
  insertInteractions,
  ownerOfAccount,
  ownerOfUser,
  type ThreadMail,
  threadMail,
  threadPage,
  threadsOf,
} from "../repositories/interactions";
import { meetingsOf, replaceMeetings } from "../repositories/meetings";
import {
  type Db,
  type Owner,
  type Sealed,
  sealedRows,
} from "../repositories/types";

export interface ContactProjectionShape {
  readonly backfill: (accountId: string) => Effect.Effect<number>;
  /* Clears what Google People left on the contacts owning `addresses`:
     addresses it linked without any history, and enriched fields. */
  readonly forgetPeople: (
    accountId: string,
    addresses: readonly string[]
  ) => Effect.Effect<void>;
  readonly merge: (intoId: string, fromId: string) => Effect.Effect<void>;
  readonly recompute: (contactIds: readonly string[]) => Effect.Effect<void>;
  readonly recordFromMessages: (
    accountId: string,
    messageIds: readonly string[]
  ) => Effect.Effect<void>;
  readonly recordMeetings: (accountId: string) => Effect.Effect<void>;
}

export class ContactProjection extends Context.Tag(
  "@avazal/contacts/ContactProjection"
)<ContactProjection, ContactProjectionShape>() {}

const BACKFILL_THREADS = 500;

const recordThreads = (
  db: Db,
  sealed: Sealed,
  mailOf: ThreadMail,
  accountId: string,
  owner: Owner,
  threadIds: readonly string[]
) =>
  Effect.gen(function* () {
    const mail = yield* mailOf(accountId, threadIds);
    const byId = new Map(mail.map((message) => [message.id, message]));
    const observed = [
      ...Map.groupBy(mail, (message) => message.threadId).values(),
    ].flatMap((thread) =>
      threadInteractions(thread, owner.addresses).map((interaction) => {
        const source = byId.get(interaction.sourceId);
        return {
          interaction,
          bulk: interaction._tag === "EmailReceived" && (source?.bulk ?? false),
          displayName: source?.names.get(interaction.address) ?? null,
        };
      })
    );
    yield* insertInteractions(db, sealed, owner, observed);
    return {
      addresses: new Set(observed.map((entry) => entry.interaction.address)),
      messages: mail.length,
    };
  });

export const ContactProjectionLive = Layer.effect(
  ContactProjection,
  Effect.gen(function* () {
    const db = yield* Database;
    const mailOf = yield* threadMail;
    const sealed = yield* sealedRows;

    const recompute = (contactIds: readonly string[]) =>
      Effect.gen(function* () {
        const rows =
          contactIds.length === 0
            ? []
            : yield* contactAddresses(db, sealed, contactIds);
        const at = yield* DateTime.nowAsDate;
        for (const owned of Map.groupBy(
          rows,
          (row) => `${row.organizationId}/${row.userId}`
        ).values()) {
          const [first] = owned;
          if (!first) {
            continue;
          }
          const withoutEvidence: string[] = [];
          const owner = yield* Effect.promise(() => ownerOfUser(db, first));
          const ownedAddresses = owned.map((row) => row.address);
          const history = yield* historyOf(db, sealed, owner, ownedAddresses);
          for (const [contactId, emails] of Map.groupBy(
            owned,
            (row) => row.contactId
          )) {
            const addresses = emails.map((row) => row.address).toSorted();
            const merged = addresses
              .flatMap((address) => history.get(address) ?? [])
              .toSorted(
                (a, b) =>
                  a.interaction.at.getTime() - b.interaction.at.getTime()
              );
            const derived = deriveContact(
              addresses,
              merged,
              owner.addresses,
              at
            );
            yield* updateDerived(
              db,
              sealed,
              { id: contactId, organizationId: first.organizationId },
              derived,
              at
            );
            if (!hasEvidence(merged)) {
              withoutEvidence.push(contactId);
            }
          }
          yield* Effect.promise(() =>
            deleteContactsWithoutEvidence(db, withoutEvidence)
          );
          yield* Effect.promise(() => notifyContactsChanged(db, first));
        }
      }).pipe(Effect.withSpan("ContactProjection.recompute"));

    const syncAddresses = (owner: Owner, addresses: ReadonlySet<string>) =>
      Effect.gen(function* () {
        const wanted = [...addresses];
        if (wanted.length === 0) {
          return;
        }
        const history = yield* historyOf(db, sealed, owner, wanted);
        const known = yield* contactsByAddress(db, sealed, owner, wanted);
        const fresh = wanted.filter(
          (address) =>
            !known.has(address) &&
            isEligible(address, history.get(address) ?? [], owner.addresses)
        );
        const created = yield* Effect.forEach(fresh, (address) =>
          Effect.map(makeBrandedId(ContactId, "cnt"), (id) => ({ id, address }))
        );
        const at = yield* DateTime.nowAsDate;
        yield* insertContacts(db, sealed, owner, created, at);
        yield* recompute([
          ...new Set([...known.values(), ...created.map((row) => row.id)]),
        ]);
      });

    const withOwner = <A>(
      accountId: string,
      empty: A,
      run: (owner: Owner) => Effect.Effect<A>
    ) =>
      Effect.flatMap(
        Effect.promise(() => ownerOfAccount(db, accountId)),
        (owner) => (owner ? run(owner) : Effect.succeed(empty))
      );

    const backfillOwner = (accountId: string, owner: Owner) =>
      Stream.paginateEffect("", (after: string) =>
        Effect.promise(() =>
          threadPage(db, accountId, after, BACKFILL_THREADS)
        ).pipe(
          Effect.map(
            (threadIds) =>
              [threadIds, Option.fromNullable(threadIds.at(-1))] as const
          )
        )
      ).pipe(
        Stream.mapEffect((threadIds) =>
          recordThreads(db, sealed, mailOf, accountId, owner, threadIds)
        ),
        Stream.runFold(
          { addresses: new Set<string>(), messages: 0 },
          (total, recorded) => ({
            addresses: new Set([...total.addresses, ...recorded.addresses]),
            messages: total.messages + recorded.messages,
          })
        ),
        Effect.tap(({ addresses }) => syncAddresses(owner, addresses)),
        Effect.map(({ messages }) => messages)
      );

    return ContactProjection.of({
      recompute,
      merge: (intoId, fromId) =>
        Effect.promise(() => mergeContacts(db, intoId, fromId)).pipe(
          Effect.flatMap((merged) =>
            merged ? recompute([intoId]) : Effect.void
          ),
          Effect.withSpan("ContactProjection.merge"),
          Effect.annotateLogs({ contactId: intoId })
        ),
      recordFromMessages: (accountId, messageIds) =>
        withOwner(accountId, undefined, (owner) =>
          Effect.gen(function* () {
            const hasHistory = yield* Effect.promise(() =>
              accountHasHistory(db, owner, accountId)
            );
            if (!hasHistory) {
              yield* backfillOwner(accountId, owner);
              return;
            }
            const threadIds = yield* Effect.promise(() =>
              threadsOf(db, accountId, messageIds)
            );
            const recorded = yield* recordThreads(
              db,
              sealed,
              mailOf,
              accountId,
              owner,
              threadIds
            );
            yield* syncAddresses(owner, recorded.addresses);
          })
        ).pipe(
          Effect.withSpan("ContactProjection.recordFromMessages"),
          Effect.annotateLogs({ accountId, messages: messageIds.length })
        ),
      recordMeetings: (accountId) =>
        withOwner(accountId, undefined, (owner) =>
          Effect.gen(function* () {
            const meetings = yield* meetingsOf(db, sealed, accountId);
            const observed = meetingInteractions(meetings, owner.addresses);
            const changed = yield* replaceMeetings(
              db,
              sealed,
              owner,
              accountId,
              observed
            );
            yield* syncAddresses(owner, changed);
            const at = yield* DateTime.nowAsDate;
            const started = yield* Effect.promise(() =>
              pastNextMeetings(db, owner, at)
            );
            yield* recompute(started);
          })
        ).pipe(
          Effect.withSpan("ContactProjection.recordMeetings"),
          Effect.annotateLogs({ accountId })
        ),
      forgetPeople: (accountId, addresses) =>
        withOwner(accountId, undefined, (owner) =>
          Effect.gen(function* () {
            const known = yield* contactsByAddress(
              db,
              sealed,
              owner,
              addresses
            );
            const contactIds = [...new Set(known.values())];
            if (contactIds.length === 0) {
              return;
            }
            const owned = yield* contactAddresses(db, sealed, contactIds);
            const history = yield* historyOf(
              db,
              sealed,
              owner,
              owned.map((row) => row.address)
            );
            const linkedOnly = [
              ...Map.groupBy(owned, (row) => row.contactId).values(),
            ].flatMap((emails) => {
              const unseen = emails.filter(
                (row) =>
                  known.has(row.address) &&
                  (history.get(row.address) ?? []).length === 0
              );
              return unseen.length < emails.length
                ? unseen.map((row) => row.address)
                : [];
            });
            yield* removeContactEmails(db, sealed, owner, linkedOnly);
            yield* recompute(contactIds);
          })
        ).pipe(
          Effect.withSpan("ContactProjection.forgetPeople"),
          Effect.annotateLogs({ accountId, addresses: addresses.length })
        ),
      backfill: (accountId) =>
        withOwner(accountId, 0, (owner) =>
          backfillOwner(accountId, owner)
        ).pipe(
          Effect.withSpan("ContactProjection.backfill"),
          Effect.annotateLogs({ accountId })
        ),
    });
  })
);
