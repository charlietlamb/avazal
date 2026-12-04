import type { LinkInput } from "../../../../src/links/link-input";
import { chronological } from "./cards";
import type { ContextInput } from "./context-input";
import { channelOf, isMessage, timeOf } from "./conversation";

const month = 30 * 86_400_000;

export const historyOf = (focal: LinkInput, input: ContextInput) => {
  const channel = channelOf(focal);
  const now = timeOf(focal);
  const confirmations = new Map(
    input.confirmed.map(({ subject, work }) => [subject, work])
  );
  const linked = Map.groupBy(
    [
      ...Map.groupBy(
        input.events
          .filter(
            (event) =>
              confirmations.has(event.subject) &&
              event.subject !== focal.subject &&
              timeOf(event) < now
          )
          .sort(chronological),
        ({ subject }) => subject
      ).values(),
    ].flatMap(([event]) => event ?? []),
    ({ subject }) => confirmations.get(subject) ?? ""
  );

  return (work: string) => {
    const events = linked.get(work) ?? [];
    const recent = events.filter((event) => timeOf(event) >= now - month);
    return {
      events,
      author: recent.filter(({ actor }) => focal.actor && actor === focal.actor)
        .length,
      channel: recent.filter(
        (event) => isMessage(event) && channel && channelOf(event) === channel
      ).length,
    };
  };
};
