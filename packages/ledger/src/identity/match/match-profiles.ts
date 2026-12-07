import { Effect } from "effect";
import type { ActorSeen } from "../../store/actors-seen";
import type { MatchProfile } from "./pair-score";
import type { StoredProfile } from "./store/actor-profiles";
import { openContact } from "./store/sealed-contact";

const GITHUB_LOGIN = /^github:user:(.+)$/;

export const matchProfiles = (
  orgId: string,
  seen: readonly ActorSeen[],
  profiles: readonly StoredProfile[]
) => {
  const byActor = new Map(profiles.map((row) => [row.actor, row]));
  return Effect.forEach(
    seen.flatMap((actor) => {
      const profile = byActor.get(actor.actor);
      return profile ? [{ actor, profile }] : [];
    }),
    ({ actor, profile }) =>
      Effect.map(
        openContact(orgId, actor.actor, profile.contact),
        (contact): MatchProfile => ({
          actor: actor.actor,
          emails: contact.emails,
          names: [
            actor.name,
            GITHUB_LOGIN.exec(actor.actor)?.[1],
            ...contact.names,
          ].filter((name): name is string => name !== undefined),
          ...(profile.photo ? { photo: profile.photo } : {}),
        })
      ),
    { concurrency: 16 }
  );
};
