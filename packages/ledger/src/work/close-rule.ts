import type { Component } from "./components";
import type { Anchor } from "./store/anchors";

const TICKET_ROLE = "ticket";
const CHANGE_ROLE = "change";
const CLOSING_REL = "implements";
const TICKET_DONE: ReadonlySet<string> = new Set([
  "closed",
  "done",
  "completed",
  "canceled",
  "cancelled",
]);
const CHANGE_FINISHED: ReadonlySet<string> = new Set(["merged", "closed"]);

export const isFinished = (
  comp: Component,
  states: ReadonlyMap<string, string>
) => {
  const stateOf = ({ subject }: Anchor) => states.get(subject) ?? "";
  const tickets = comp.anchors.filter(({ role }) => role === TICKET_ROLE);
  const changes = comp.anchors.filter(({ role }) => role === CHANGE_ROLE);
  if (!changes.every((anchor) => CHANGE_FINISHED.has(stateOf(anchor)))) {
    return false;
  }
  if (tickets.length === 0) {
    return changes.length > 0;
  }
  const merged = new Map(
    changes
      .filter((anchor) => stateOf(anchor) === "merged")
      .map((anchor) => [anchor.subject, anchor] as const)
  );
  const closedBy = (ticket: Anchor) =>
    comp.edges.some((edge) => {
      const change = merged.get(edge.from);
      return (
        edge.rel === CLOSING_REL &&
        edge.to === ticket.subject &&
        change !== undefined &&
        change.lastAt >= ticket.lastAt
      );
    });
  return tickets.every(
    (anchor) => TICKET_DONE.has(stateOf(anchor)) || closedBy(anchor)
  );
};
