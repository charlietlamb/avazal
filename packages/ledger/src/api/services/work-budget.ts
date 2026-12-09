import { MAX_WORK_EVENTS, type WorkView } from "../../schema/work-get";
import { edgesWithin, firstWithin, leadOf, trimmed } from "./within-budget";

type WorkEvents = WorkView["events"];

const LATER_EVENTS = "raise skip by the events returned to read on.";

const anchorLead = ({ events, item }: WorkView) =>
  Math.min(
    events.findIndex(({ subject }) => subject === item.anchor) + 1,
    MAX_WORK_EVENTS / 2
  );

export const workWithin = (
  view: WorkView,
  skip: number | undefined,
  budgeted = true
): WorkView & { readonly hint?: string } => {
  const events = view.events.map(trimmed);
  if (skip !== undefined) {
    const page = (kept: WorkEvents) => ({ ...view, events: kept });
    return budgeted ? firstWithin(events, page, LATER_EVENTS) : page(events);
  }
  const lead = anchorLead(view);
  const build = (kept: WorkEvents) => ({
    ...view,
    events: kept,
    ...(kept.length < view.eventCount
      ? { leading: leadOf(kept.length, lead) }
      : {}),
  });
  return budgeted
    ? edgesWithin(lead)(
        events,
        build,
        `pass skip: ${leadOf(view.events.length, lead)} to read the earlier events in order.`
      )
    : build(events);
};
