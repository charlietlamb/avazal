import type { WeeklyRange } from "@avazal/schema/calendar/scheduling";
import { Button } from "@avazal/ui/components/buttons/button";
import { useState } from "react";
import { WeekRows } from "@/components/settings/scheduling/week-rows";
import {
  blocksSummary,
  rangesProblem,
} from "@/settings/scheduling/scheduling-form";

const EDITOR_ID = "focus-time-editor";

const toggleLabel = (open: boolean, empty: boolean) => {
  if (open) {
    return "Done";
  }
  return empty ? "Add" : "Edit";
};

export function FocusTime({
  onChange,
  ranges,
}: {
  readonly onChange: (ranges: readonly WeeklyRange[]) => void;
  readonly ranges: readonly WeeklyRange[];
}) {
  const [editing, setEditing] = useState(false);
  const broken = rangesProblem(ranges) !== null;
  const open = editing || broken;
  return (
    <li className="flex flex-col pb-1.5">
      <div className="flex h-10 shrink-0 items-center justify-between gap-4 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="shrink-0 text-ink-secondary text-label leading-5">
            Focus time
          </h3>
          <span className="truncate text-ink-faint text-xs leading-4">
            Kept free of meetings
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1 text-ink-muted text-xs leading-4">
          <span>{blocksSummary(ranges)}</span>
          <span aria-hidden>·</span>
          <Button
            aria-controls={EDITOR_ID}
            aria-expanded={open}
            className="h-5 px-0 text-xs"
            disabled={broken}
            onClick={() => setEditing(!editing)}
            size="mail-sm"
            type="button"
            variant="quiet"
          >
            {toggleLabel(open, ranges.length === 0)}
          </Button>
        </div>
      </div>
      {open ? (
        <div className="flex flex-col" id={EDITOR_ID}>
          <WeekRows
            empty="None"
            id="focus-blocks"
            noun="focus time"
            onChange={onChange}
            ranges={ranges}
          />
        </div>
      ) : null}
    </li>
  );
}
