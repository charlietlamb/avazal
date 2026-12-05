import { type LinkEvent, millisOf, textAt } from "./link-event";

const terminalStates: ReadonlySet<string> = new Set([
  "merged",
  "closed",
  "done",
  "completed",
  "canceled",
  "cancelled",
]);

const stateOf = (event: LinkEvent) =>
  textAt(event, "data.state")?.toLowerCase();

const lastState = (history: readonly LinkEvent[], at: number) =>
  history
    .filter((event) => millisOf(event) < at && stateOf(event) !== undefined)
    .reduce<LinkEvent | undefined>(
      (last, event) =>
        last === undefined || millisOf(event) >= millisOf(last) ? event : last,
      undefined
    );

export const openAt = (history: readonly LinkEvent[], at: number) => {
  const last = lastState(history, at);
  return (
    history.some((event) => millisOf(event) <= at) &&
    !terminalStates.has((last && stateOf(last)) ?? "")
  );
};
