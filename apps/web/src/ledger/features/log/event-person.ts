import { accountName } from "@avazal/ledger/identity/person-actor";
import type { EventView } from "@/ledger/api/contract/event";
import type { ActorPerson, PersonRef } from "@/ledger/api/contract/person";

const GITHUB_ACTOR = /^github:(user|bot):(\S+)$/;

type Data = Readonly<Record<string, unknown>>;

type ActorEvent = Pick<EventView, "actor" | "person"> & {
  readonly data?: Data;
};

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

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

const statedPerson = ({ actor, data }: ActorEvent): ActorPerson | undefined => {
  const name = textOf(data?.actorName);
  if (actor === undefined || name === undefined) {
    return;
  }
  const image = textOf(data?.actorImage);
  return { id: actor, name, ...(image ? { image } : {}) };
};

export const linkedPerson = (event: ActorEvent): PersonRef | undefined => {
  const image =
    event.person?.image ??
    githubPerson(event)?.image ??
    textOf(event.data?.actorImage);
  return event.person && image ? { ...event.person, image } : event.person;
};

export const eventPerson = (event: ActorEvent): ActorPerson | undefined =>
  linkedPerson(event) ?? statedPerson(event) ?? githubPerson(event);

export const accountPerson = (actor: string, data?: Data): ActorPerson =>
  statedPerson({ actor, data }) ??
  githubPerson({ actor, data }) ?? { id: actor, name: accountName(actor) };
