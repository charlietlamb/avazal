import { Effect, Option } from "effect";
import type { ActorSeen } from "../../store/actors-seen";
import { ProfileContacts } from "./contacts/profile-contacts";
import { MATCH_RULES } from "./match-rules";
import { normalEmail, providerOf } from "./pair-score";
import { PhotoReader } from "./photo-reader";
import { customPhotoUrl } from "./photo-url";
import type { StoredProfile } from "./store/actor-profiles";
import { type Contact, NO_CONTACT, sealContact } from "./store/sealed-contact";

const DAY_MS = 86_400_000;

const daysBefore = (now: Date, days: number) =>
  new Date(now.getTime() - days * DAY_MS);

export const staleBefore = (now: Date) =>
  daysBefore(now, MATCH_RULES.refreshDays);

const retryAt = (now: Date) =>
  daysBefore(now, MATCH_RULES.refreshDays - MATCH_RULES.retryDays);

const photoUrlOf = ({ actor, image }: ActorSeen) =>
  customPhotoUrl(providerOf(actor), image) ?? null;

const isStale = (now: Date, row: StoredProfile | undefined, seen: ActorSeen) =>
  row === undefined ||
  row.image !== photoUrlOf(seen) ||
  row.checkedAt < staleBefore(now);

const sealed = (orgId: string, actor: string, contact: Contact) =>
  sealContact(orgId, actor, {
    names: contact.names,
    emails: contact.emails.flatMap((email) => normalEmail(email) ?? []),
  });

export const refreshProfiles = (
  orgId: string,
  seen: readonly ActorSeen[],
  stored: readonly StoredProfile[],
  now: Date
) =>
  Effect.gen(function* () {
    const byActor = new Map(stored.map((row) => [row.actor, row]));
    const stale = seen.filter((actor) =>
      isStale(now, byActor.get(actor.actor), actor)
    );
    const contacts = yield* (yield* ProfileContacts).read(
      orgId,
      stale.map(({ actor }) => actor)
    );
    const reader = yield* PhotoReader;
    return yield* Effect.forEach(
      stale,
      (actor) =>
        Effect.gen(function* () {
          const url = photoUrlOf(actor);
          const kept = byActor.get(actor.actor);
          const found = contacts.get(actor.actor) ?? Option.none();
          const print =
            url === null
              ? Option.some(null)
              : Option.map(yield* reader.print(url), (print) =>
                  print.kind === "custom" ? print.hash : null
                );
          const failed =
            Option.isNone(print) ||
            (contacts.has(actor.actor) && Option.isNone(found));
          const contact = Option.match(found, {
            onNone: () =>
              kept
                ? Effect.succeed(kept.contact)
                : sealed(orgId, actor.actor, NO_CONTACT),
            onSome: (value) => sealed(orgId, actor.actor, value),
          });
          return {
            actor: actor.actor,
            image: url,
            photo: Option.getOrElse(print, () => kept?.photo ?? null),
            contact: yield* contact,
            team: Option.getOrElse(
              Option.flatMapNullable(found, ({ team }) => team),
              () => kept?.team ?? false
            ),
            checkedAt: failed ? retryAt(now) : now,
          } satisfies StoredProfile;
        }),
      { concurrency: 4 }
    );
  });
