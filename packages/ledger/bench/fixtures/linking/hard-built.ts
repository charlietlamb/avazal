import type { FixtureEvent } from "../fixture-event";
import type { HardLink, HardWorkItem } from "./hard-set";

export interface Built {
  readonly events: FixtureEvent[];
  readonly links: HardLink[];
  readonly workItem: HardWorkItem;
}

type Descriptor = Omit<HardWorkItem, "events" | "subjects">;

export const assemble = (
  descriptor: Descriptor,
  events: FixtureEvent[],
  links: HardLink[]
): Built => ({
  events,
  links,
  workItem: {
    ...descriptor,
    events: events.map(({ input }) => input.idempotencyKey),
    subjects: [...new Set(events.map(({ input }) => input.subject))],
  },
});

export const link = (
  workItem: string,
  from: FixtureEvent,
  to: string,
  evidence: HardLink["evidence"]
): HardLink => ({
  workItem,
  from: from.input.idempotencyKey,
  to,
  evidence,
});
