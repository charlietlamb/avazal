import type { FixtureEvent } from "../fixture-event";
import type { Refs } from "./hard-copy";
import { pullUrl } from "./hard-github";
import { issueUrl } from "./hard-linear";
import type { Plan } from "./hard-plan";
import type { Shape } from "./hard-shape";
import type { Writer } from "./hard-writer";
import { pullEvents } from "./item-pull-events";
import { threadEvents } from "./item-thread-events";
import { issueOf, ticketEvents } from "./item-ticket-events";
import { workEvents } from "./item-work-events";

export interface ItemEvents {
  readonly commit?: FixtureEvent;
  readonly created: FixtureEvent;
  readonly done?: FixtureEvent;
  readonly headRef: string;
  readonly merged?: FixtureEvent;
  readonly opened: FixtureEvent;
  readonly refs: Refs;
  readonly replies: FixtureEvent[];
  readonly review?: FixtureEvent;
  readonly root: FixtureEvent;
  readonly rootTs: string;
  readonly session?: FixtureEvent;
}

export const eventsOf = (
  plan: Plan,
  shape: Shape,
  write: Writer
): ItemEvents => {
  const issue = issueOf(plan);
  const refs = { prUrl: pullUrl(plan.pull), ticketUrl: issueUrl(issue) };
  const pull = pullEvents(plan, shape, write, refs);
  return {
    refs,
    ...ticketEvents(plan, shape, write, issue),
    ...pull,
    ...workEvents(plan, shape, write, refs, pull.headRef),
    ...threadEvents(plan, shape, write, refs),
  };
};
