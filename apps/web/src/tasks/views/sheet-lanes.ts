import type { FieldKind, TaskField } from "@avazal/schema/tasks/tasks";

const LANE_WIDTH: Readonly<Record<FieldKind, number>> = {
  Text: 172,
  Choice: 144,
  Person: 150,
  Date: 104,
  Number: 96,
  Checkbox: 112,
  Rating: 112,
  Vote: 80,
  Link: 172,
  Contact: 172,
  Ref: 150,
  Agent: 184,
  Unknown: 160,
};

const PRIORITY_WIDTH = 96;
const ACTIONS_WIDTH = 40;
/* Board 05 drops Priority beside the pane with 366px of title, board 01 keeps every lane with 416. */
const TITLE_MIN = 400;

interface SheetLane {
  readonly field: TaskField;
  readonly width: number;
}

export interface SheetLanes {
  readonly dropped: readonly TaskField[];
  readonly lanes: readonly SheetLane[];
}

const MARK_WIDTH = 16;

const laneOf = (field: TaskField): SheetLane => ({
  field,
  width:
    (field.role === "priority" ? PRIORITY_WIDTH : LANE_WIDTH[field.type._tag]) +
    (field.origin === "avazal" ? MARK_WIDTH : 0),
});

export const fitLanes = (
  fields: readonly TaskField[],
  available: number
): SheetLanes => {
  const lanes = fields.map(laneOf);
  let used = ACTIONS_WIDTH;
  let count = 0;
  for (const lane of lanes) {
    if (available - used - lane.width < TITLE_MIN) {
      break;
    }
    used += lane.width;
    count += 1;
  }
  return { lanes: lanes.slice(0, count), dropped: fields.slice(count) };
};
