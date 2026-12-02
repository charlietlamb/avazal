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
const TITLE_MIN = 400;
const MARK_WIDTH = 16;

interface SheetLane {
  readonly field: TaskField;
  readonly width: number;
}

export interface SheetLanes {
  readonly lanes: readonly SheetLane[];
  readonly minWidth: number;
}

const laneOf = (field: TaskField): SheetLane => ({
  field,
  width:
    (field.role === "priority" ? PRIORITY_WIDTH : LANE_WIDTH[field.type._tag]) +
    (field.origin === "avazal" ? MARK_WIDTH : 0),
});

export const sheetLanes = (fields: readonly TaskField[]): SheetLanes => {
  const lanes = fields.map(laneOf);
  return {
    lanes,
    minWidth: lanes.reduce(
      (sum, lane) => sum + lane.width,
      TITLE_MIN + ACTIONS_WIDTH
    ),
  };
};
