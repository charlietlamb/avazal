import type { LinkEvent } from "../extract/link-event";
import { textAt } from "../extract/link-event";
import type { ActorNames } from "./store/actor-names";
import { docOf, type WorkDoc } from "./work-doc";

export const threadDoc = (
  root: string,
  events: readonly LinkEvent[],
  names: ActorNames
) => docOf(root, events, names.nameOf, names.personOf);

export type ActorNamesInput = ReadonlyMap<string, string>;

const rootOf = (event: LinkEvent) =>
  event.subject.startsWith("slack:")
    ? (textAt(event, "data.parent") ??
      event.refs.find((ref) => ref.rel === "replies_to")?.to ??
      event.subject)
    : event.subject;

export const docsOf = (
  events: readonly LinkEvent[],
  names: ActorNames
): WorkDoc[] =>
  [...Map.groupBy(events, rootOf)].flatMap(([subject, group]) => {
    const doc = docOf(subject, group, names.nameOf, names.personOf);
    return doc ? [doc] : [];
  });
