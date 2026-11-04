import type { FieldKind, TaskField } from "@avazal/schema/tasks";

const LANE_WIDTH: Readonly<Record<FieldKind, number>> = {
  Text: 240,
  Choice: 144,
  Person: 156,
  Date: 120,
  Number: 96,
  Checkbox: 112,
  Rating: 112,
  Vote: 80,
  Link: 224,
  Ref: 176,
  Unknown: 160,
};

const PRIORITY_WIDTH = 96;
const RIGHT_INSET = 12;
const MORE_LANE = 156;
const TITLE_MIN = 480;

interface SheetLane {
  readonly field: TaskField;
  readonly last: boolean;
  readonly width: number;
}

export interface SheetLanes {
  readonly dropped: readonly TaskField[];
  readonly lanes: readonly SheetLane[];
}

const baseWidth = (field: TaskField) =>
  field.role === "priority" ? PRIORITY_WIDTH : LANE_WIDTH[field.type._tag];

const lanesOf = (
  fields: readonly TaskField[],
  more: boolean
): readonly SheetLane[] =>
  fields.map((field, index) => {
    const last = index === fields.length - 1;
    const width = baseWidth(field);
    return {
      field,
      last,
      width: last ? Math.max(width + RIGHT_INSET, more ? MORE_LANE : 0) : width,
    };
  });

const total = (lanes: readonly SheetLane[]) =>
  lanes.reduce((sum, lane) => sum + lane.width, 0);

export const fitLanes = (
  fields: readonly TaskField[],
  available: number
): SheetLanes => {
  for (let count = fields.length; count > 0; count--) {
    const lanes = lanesOf(fields.slice(0, count), count < fields.length);
    if (available - total(lanes) >= TITLE_MIN) {
      return { lanes, dropped: fields.slice(count) };
    }
  }
  return { lanes: [], dropped: fields };
};
