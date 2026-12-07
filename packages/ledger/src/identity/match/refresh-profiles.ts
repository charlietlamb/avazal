import { Effect, Option } from "effect";
import type { ActorSeen } from "../../store/actors-seen";
import { ProfileContacts } from "./contacts/profile-contacts";
import { MATCH_RULES } from "./match-rules";
import { normalEmail, providerOf } from "./pair-score";
import { PhotoReader } from "./photo-reader";
import { customPhotoUrl } from "./photo-url";
import type { StoredProfile } from "./store/actor-profiles";
import { NO_CONTACT, sealContact } from "./store/sealed-contact";

const DAY_MS = 86_400_000;

const photoUrlOf = ({ actor, image }: ActorSeen) =>
  customPhotoUrl(providerOf(actor), image) ?? null;

const isStale = (now: Date, row: StoredProfile | undefined, seen: ActorSeen) =>
  row === undefined ||
  row.image !== photoUrlOf(seen) ||
  now.getTime() - row.checkedAt.getTime() > MATCH_RULES.refreshDays * DAY_MS;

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
          const print = url === null ? Option.none() : yield* reader.print(url);
          const found = contacts.get(actor.actor);
          const kept = byActor.get(actor.actor)?.contact;
          return {
            actor: actor.actor,
            image: url,
            photo: Option.match(print, {
              onNone: () => null,
              onSome: (found) => (found.kind === "custom" ? found.hash : null),
            }),
            contact:
              found === undefined && kept !== undefined
                ? kept
                : yield* sealContact(orgId, actor.actor, {
                    names: (found ?? NO_CONTACT).names,
                    emails: (found ?? NO_CONTACT).emails.flatMap(
                      (email) => normalEmail(email) ?? []
                    ),
                  }),
            checkedAt: now,
          } satisfies StoredProfile;
        }),
      { concurrency: 4 }
    );
  });
