import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import { ContactId } from "@avazal/schema/contacts";
import { Context, DateTime, Effect, Layer, Option, Stream } from "effect";
import {
  deriveContact,
  hasEvidence,
  isEligible,
} from "../domain/derive-contact";
import { meetingInteractions, threadInteractions } from "../domain/interaction";
import { enrichContact } from "../domain/people-merge";
import { notifyContactsChanged } from "../repositories/contact-book";
import {
  contactAddresses,
  contactsByAddress,
  deleteContactsWithoutEvidence,
  insertContacts,
  mergeContacts,
  pastNextMeetings,
  updateDerived,
} from "../repositories/contacts";
import { accountHasHistory, historyOf } from "../repositories/history";
import {
  type Db,
  insertInteractions,
  type Owner,
  ownerOfAccount,
  ownerOfUser,
  type Sealed,
  sealedRows,
  type ThreadMail,
  threadMail,
  threadPage,
  threadsOf,
} from "../repositories/interactions";
import { meetingsOf, replaceMeetings } from "../repositories/meetings";
import { attachAddresses, profilesFor } from "../repositories/people";

export interface ContactProjectionShape {
  readonly backfill: (accountId: string) => Effect.Effect<number>;
  /* Re-enriches the contacts owning `addresses` after People changed, first
     attaching each linked group's unowned addresses to its contact. */
  readonly enrichFromPeople: (
    accountId: string,
    addresses: readonly string[],
    linked: readonly (readonly string[])[]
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
  Effect.flatMap(mailOf(accountId, threadIds), (mail) =>
    Effect.promise(async () => {
      const byId = new Map(mail.map((message) => [message.id, message]));
      const observed = [
        ...Map.groupBy(mail, (message) => message.threadId).values(),
      ].flatMap((thread) =>
        threadInteractions(thread, owner.addresses).map((interaction) => {
          const source = byId.get(interaction.sourceId);
          return {
            interaction,
            bulk:
              interaction._tag === "EmailReceived" && (source?.bulk ?? false),
            displayName: source?.names.get(interaction.address) ?? null,
          };
        })
      );
      await insertInteractions(db, sealed, owner, observed);
      return {
        addresses: new Set(observed.map((entry) => entry.interaction.address)),
        messages: mail.length,
      };
    })
  );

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
            : yield* Effect.promise(() =>
                contactAddresses(db, sealed, contactIds)
              );
        const at = yield* DateTime.nowAsDate;
        const withoutEvidence: string[] = [];
        for (const owned of Map.groupBy(
          rows,
          (row) => `${row.organizationId}/${row.userId}`
        ).values()) {
          const [first] = owned;
          if (!first) {
            continue;
          }
          const owner = yield* Effect.promise(() => ownerOfUser(db, first));
          const ownedAddresses = owned.map((row) => row.address);
          const [history, profiles] = yield* Effect.promise(() =>
            Promise.all([
              historyOf(db, sealed, owner, ownedAddresses),
              profilesFor(db, sealed, first, ownedAddresses),
            ])
          );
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
            const enriched = enrichContact(derived, [
              ...new Set(
                addresses.flatMap((address) => profiles.get(address) ?? [])
              ),
            ]);
            yield* Effect.promise(() =>
              updateDerived(
                db,
                sealed,
                { id: contactId, organizationId: first.organizationId },
                { ...derived, ...enriched },
                at
              )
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
        const history = yield* Effect.promise(() =>
          historyOf(db, sealed, owner, wanted)
        );
        const known = yield* Effect.promise(() =>
          contactsByAddress(db, sealed, owner, wanted)
        );
        const fresh = wanted.filter(
          (address) =>
            !known.has(address) &&
            isEligible(address, history.get(address) ?? [], owner.addresses)
        );
        const created = yield* Effect.forEach(fresh, (address) =>
          Effect.map(makeBrandedId(ContactId, "cnt"), (id) => ({ id, address }))
        );
        const at = yield* DateTime.nowAsDate;
        yield* Effect.promise(() =>
          insertContacts(db, sealed, owner, created, at)
        );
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
            const meetings = yield* Effect.promise(() =>
              meetingsOf(db, sealed, accountId)
            );
            const observed = meetingInteractions(meetings, owner.addresses);
            const changed = yield* Effect.promise(() =>
              replaceMeetings(db, sealed, owner, accountId, observed)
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
      enrichFromPeople: (accountId, addresses, linked) =>
        withOwner(accountId, undefined, (owner) =>
          Effect.gen(function* () {
            const wanted = [...new Set([...addresses, ...linked.flat()])];
            if (wanted.length === 0) {
              return;
            }
            const known = yield* Effect.promise(() =>
              contactsByAddress(db, sealed, owner, wanted)
            );
            const attached = yield* Effect.promise(() =>
              attachAddresses(db, sealed, owner, known, linked)
            );
            yield* recompute([...new Set([...known.values(), ...attached])]);
          })
        ).pipe(
          Effect.withSpan("ContactProjection.enrichFromPeople"),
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
