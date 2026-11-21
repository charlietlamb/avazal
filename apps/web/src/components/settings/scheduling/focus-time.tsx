import type { WeeklyRange } from "@avazal/schema/calendar/scheduling";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { useState } from "react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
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

const description = (ranges: readonly WeeklyRange[]) =>
  ranges.length === 0
    ? "Blocks Avazal keeps free of meetings."
    : `${blocksSummary(ranges)} kept free of meetings.`;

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
    <List.Row>
      <List.Content>
        <List.Title>Focus time</List.Title>
        <List.Description>{description(ranges)}</List.Description>
      </List.Content>
      <SettingsLane kind="action">
        <Button
          aria-controls={EDITOR_ID}
          aria-expanded={open}
          className="text-xs"
          disabled={broken}
          onClick={() => setEditing(!editing)}
          size="mail"
          type="button"
          variant="line"
        >
          {toggleLabel(open, ranges.length === 0)}
        </Button>
      </SettingsLane>
      {open ? (
        <div className="-mx-4 flex basis-full flex-col pb-1" id={EDITOR_ID}>
          <WeekRows
            empty="None"
            id="focus-blocks"
            noun="focus time"
            onChange={onChange}
            ranges={ranges}
          />
        </div>
      ) : null}
    </List.Row>
  );
}
