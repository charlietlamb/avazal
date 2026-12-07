import type { LinkModel } from "../model/link-model";
import { extract } from "./engine";
import type { Found } from "./extraction";
import type { LinkEvent } from "./link-event";
import { type Lookup, references } from "./resolve";

export const referencedSubjects = (
  model: LinkModel,
  events: readonly LinkEvent[]
) => {
  const asked = new Map<string, number | undefined>();
  const probe: Lookup = {
    firstSeen: (subject) => {
      asked.set(subject, undefined);
      return asked.get(subject);
    },
    keyspaceSeen: () => false,
  };
  for (const event of events) {
    references(model, event, probe);
  }
  return [...asked.keys()];
};

export const extractThread = (
  model: LinkModel,
  events: readonly LinkEvent[],
  lookup: Lookup,
  nearby: readonly LinkEvent[] = []
) => {
  const context = [...events, ...nearby];
  const extracted = events.map((event) =>
    extract(
      model,
      event,
      lookup,
      context.filter((other) => other.id !== event.id)
    )
  );
  const links: Found[] = [
    ...new Map(
      extracted
        .flatMap(({ links: found }) => found)
        .map((link) => [`${link.from}|${link.rel}|${link.to}`, link] as const)
    ).values(),
  ];
  const cited = new Set([
    ...links.map(({ to }) => to),
    ...extracted.flatMap(({ candidates }) => candidates.map(({ to }) => to)),
  ]);
  return { links, cited };
};
