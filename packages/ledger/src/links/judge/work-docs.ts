import { statedName } from "../../schema/stated-name";
import type { LinkEvent } from "../extract/link-event";
import { textAt } from "../extract/link-event";
import { type ActorNames, CONVERSATION, docOf, type WorkDoc } from "./work-doc";

export type ActorNamesInput = ReadonlyMap<string, string>;

export const statedNames = (events: readonly LinkEvent[]): ActorNamesInput =>
  new Map(
    events.flatMap((event) => {
      const name = statedName(event.data);
      return event.actor && name ? [[event.actor, name] as const] : [];
    })
  );

const rootOf = (event: LinkEvent) =>
  CONVERSATION.test(event.subject)
    ? (textAt(event, "data.parent") ??
      event.refs.find((ref) => ref.rel === "replies_to")?.to ??
      event.subject)
    : event.subject;

export const docsOf = (
  events: readonly LinkEvent[],
  names: ActorNames
): WorkDoc[] =>
  [...Map.groupBy(events, rootOf)].flatMap(([subject, group]) => {
    const doc = docOf(subject, group, names);
    return doc ? [doc] : [];
  });
