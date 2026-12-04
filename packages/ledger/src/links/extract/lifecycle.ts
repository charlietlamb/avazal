import { type LinkEvent, millisOf, textAt } from "./link-event";

const terminalStates: ReadonlySet<string> = new Set([
  "merged",
  "closed",
  "done",
  "completed",
  "canceled",
  "cancelled",
]);

const isTerminal = (event: LinkEvent) =>
  terminalStates.has(textAt(event, "data.state")?.toLowerCase() ?? "");

export const openAt = (history: readonly LinkEvent[], at: number) =>
  history.some((event) => millisOf(event) <= at) &&
  !history.some((event) => millisOf(event) < at && isTerminal(event));
