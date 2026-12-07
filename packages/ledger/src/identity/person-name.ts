import { accountName, UNKNOWN_NAME } from "./person-actor";

export const NAME_MAX = 200;

type NameOf = (actor: string) => string | undefined;

const NAME_SOURCES = ["slack", "linear", "email", "github"];

const handleOf = (actor: string) =>
  (actor.split(":").at(-1) || actor).slice(0, NAME_MAX);

const rankOf = (actor: string, name: string | undefined) => {
  const rank = NAME_SOURCES.indexOf(actor.split(":")[0] ?? "");
  const isHandle = name === undefined || name === handleOf(actor);
  return (isHandle ? NAME_SOURCES.length : 0) + (rank === -1 ? 0 : rank);
};

const fallbackName = (actors: readonly string[]) =>
  (
    actors.map(accountName).find((name) => name !== UNKNOWN_NAME) ??
    UNKNOWN_NAME
  ).slice(0, NAME_MAX);

export const rankedActors = (actors: readonly string[], nameOf: NameOf) =>
  actors.toSorted((a, b) => rankOf(a, nameOf(a)) - rankOf(b, nameOf(b)));

export const personName = (actors: readonly string[], nameOf: NameOf) => {
  const ranked = rankedActors(actors, nameOf);
  return ranked.map(nameOf).find(Boolean) ?? fallbackName(ranked);
};
