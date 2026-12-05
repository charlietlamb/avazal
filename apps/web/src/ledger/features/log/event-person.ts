import type { EventView } from "@/ledger/api/contract/event";
import type { PersonRef } from "@/ledger/api/contract/person";

const GITHUB_ACTOR = /^github:(user|bot):(\S+)$/;

export type ActorPerson = Omit<PersonRef, "id"> & { readonly id: string };

type ActorEvent = Pick<EventView, "actor" | "data" | "person">;

const loginImage = (kind: string, login: string) =>
  kind === "user"
    ? `https://github.com/${encodeURIComponent(login)}.png?size=64`
    : undefined;

const githubPerson = ({ actor, data }: ActorEvent): ActorPerson | undefined => {
  const [, kind, login] = GITHUB_ACTOR.exec(actor ?? "") ?? [];
  if (kind === undefined || login === undefined) {
    return;
  }
  const stored = data?.actorImage;
  const image = typeof stored === "string" ? stored : loginImage(kind, login);
  return { id: actor as string, name: login, ...(image ? { image } : {}) };
};

export const linkedPerson = (event: ActorEvent): PersonRef | undefined => {
  const image = event.person?.image ?? githubPerson(event)?.image;
  return event.person && image ? { ...event.person, image } : event.person;
};

export const eventPerson = (event: ActorEvent): ActorPerson | undefined =>
  linkedPerson(event) ?? githubPerson(event);
