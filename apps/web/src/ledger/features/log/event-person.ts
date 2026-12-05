import type { EventView } from "@/ledger/api/contract/event";
import type { PersonRef } from "@/ledger/api/contract/person";

const GITHUB_ACTOR = /^github:(?:user|bot):(\S+)$/;

export type ActorPerson = Omit<PersonRef, "id"> & { readonly id: string };

const githubPerson = (actor: string): ActorPerson | undefined => {
  const login = GITHUB_ACTOR.exec(actor)?.[1];
  return login === undefined
    ? undefined
    : {
        id: actor,
        name: login,
        image: `https://github.com/${encodeURIComponent(login)}.png?size=64`,
      };
};

export const eventPerson = ({
  person,
  actor,
}: Pick<EventView, "actor" | "person">): ActorPerson | undefined =>
  person ?? (actor === undefined ? undefined : githubPerson(actor));
