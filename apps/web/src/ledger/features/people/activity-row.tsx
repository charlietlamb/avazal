import { Link } from "@tanstack/react-router";
import type { EventView } from "@/ledger/api/contract/event";
import {
  ACTIVITY_ROW,
  ActivityLine,
} from "@/ledger/features/people/activity-line";

export function ActivityRow({ event }: { readonly event: EventView }) {
  return (
    <Link className={ACTIVITY_ROW} search={{ open: event.id }} to="/">
      <ActivityLine event={event} />
    </Link>
  );
}
