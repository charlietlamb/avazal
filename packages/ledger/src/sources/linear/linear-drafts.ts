import { isPersonActor } from "../../identity/person-actor";
import type { Draft } from "../github/drafted";
import type { Actor } from "./linear-payloads";

const SLOT_MAX = 200;
const EVENT_KEY_MAX = 300;
const DATA = "data.";

type Fields = Readonly<Record<string, unknown>>;

export const issueSubject = (identifier: string) => `linear:${identifier}`;

type LinearActor = typeof Actor.Type | null | undefined;

const isLinearPerson = (actor: NonNullable<LinearActor>) =>
  actor.type === "user" && isPersonActor(`linear:user:${actor.id}`, actor.name);

const actorKey = (actor: LinearActor) =>
  actor
    ? `linear:${isLinearPerson(actor) ? "user" : "app"}:${actor.id}`
    : undefined;

const actorFields = (actor: LinearActor) => ({
  "data.actorName": actor?.name,
  "data.actorImage": actor?.avatarUrl,
});

export const clip = (max: number) => (value: string | null | undefined) =>
  value ? value.slice(0, max) : undefined;

const present = (fields: Fields) =>
  Object.entries(fields).filter(
    ([path, value]) =>
      value !== undefined && (value !== null || path === "data.assigneeId")
  );

export const drafted = (
  key: string,
  event: {
    readonly type: string;
    readonly subject: string;
    readonly title: string;
    readonly occurredAt: string;
    readonly actor: LinearActor;
    readonly url?: string | null;
  },
  fields: { readonly owner: Fields; readonly human: Fields }
): Draft => {
  const actor = actorKey(event.actor);
  const owner = present({ ...fields.owner, ...actorFields(event.actor) });
  const human = present(fields.human);
  const strip = (entries: typeof owner) =>
    entries.map(([path, value]) => [path.slice(DATA.length), value] as const);
  const text = human.find(([path]) => path === "text")?.[1];
  return {
    slot: key.slice(-SLOT_MAX),
    eventKey: key.slice(-EVENT_KEY_MAX),
    refTier: "verified",
    event: {
      type: event.type,
      subject: event.subject,
      title: event.title,
      occurredAt: event.occurredAt,
      ...(actor ? { actor } : {}),
      ...(event.url ? { url: event.url } : {}),
      ...(typeof text === "string" ? { text } : {}),
      data: {
        ...Object.fromEntries(
          strip([...owner, ...human].filter(([path]) => path.startsWith(DATA)))
        ),
        provenance: Object.fromEntries([
          ["title", "human"],
          ...owner.map(([path]) => [path, "owner"]),
          ...human.map(([path]) => [path, "human"]),
        ]),
      },
    },
  };
};
