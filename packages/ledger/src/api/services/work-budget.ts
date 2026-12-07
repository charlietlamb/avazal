import { MAX_WORK_EVENTS, type WorkView } from "../../schema/work-get";
import { edgesWithin, firstWithin, leadOf, trimmed } from "./within-budget";

const LATER_EVENTS = "raise skip by the events returned to read on.";

const anchorLead = ({ events, item }: WorkView) =>
  Math.min(
    events.findIndex(({ subject }) => subject === item.anchor) + 1,
    MAX_WORK_EVENTS / 2
  );

export const workWithin = (view: WorkView, skip: number | undefined) => {
  if (skip !== undefined) {
    return firstWithin(
      view.events.map(trimmed),
      (events) => ({ ...view, events }),
      LATER_EVENTS
    );
  }
  const lead = anchorLead(view);
  return edgesWithin(lead)(
    view.events.map(trimmed),
    (events) => ({
      ...view,
      events,
      ...(events.length < view.eventCount
        ? { leading: leadOf(events.length, lead) }
        : {}),
    }),
    `pass skip: ${leadOf(view.events.length, lead)} to read the earlier events in order.`
  );
};
