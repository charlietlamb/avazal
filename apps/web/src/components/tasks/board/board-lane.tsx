import type { TaskField } from "@avazal/schema/tasks/tasks";
import type { KeyboardEvent } from "react";
import { BoardCard } from "@/components/tasks/board/board-card";
import { BoardColumn } from "@/components/tasks/board/board-column";
import { LaneLead } from "@/components/tasks/board/lane-lead";
import {
  laneId,
  type useBoardDrag,
} from "@/components/tasks/board/use-board-drag";
import { NewTaskRow } from "@/components/tasks/table/new-task-row";
import type { BoardLane as Lane } from "@/tasks/views/board-lanes";
import { groupValues } from "@/tasks/views/group-value";

export function BoardLane({
  canCreate,
  drag,
  field,
  fields,
  lane,
  onCardKey,
}: {
  readonly canCreate: boolean;
  readonly drag: ReturnType<typeof useBoardDrag>;
  readonly field: TaskField | undefined;
  readonly fields: readonly TaskField[];
  readonly lane: Lane;
  readonly onCardKey: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  return (
    <BoardColumn
      aria-label={lane.label}
      data-design="board-lane"
      {...drag.lane(lane.key)}
    >
      <header className="flex h-8 shrink-0 items-center gap-2 px-1">
        {field === undefined ? null : (
          <LaneLead field={field} laneKey={lane.key} tasks={lane.tasks} />
        )}
        <h3 className="truncate font-medium text-ink text-label leading-4.5">
          {lane.label}
        </h3>
        <span className="text-ink-subtle text-xs tabular-nums leading-4">
          {lane.tasks.length}
        </span>
      </header>
      {lane.tasks.map((task) => (
        <BoardCard
          dragging={drag.dragging === task.id}
          fields={fields}
          key={task.id}
          onKeyDown={onCardKey}
          task={task}
          {...drag.card(task.id, lane.key)}
        />
      ))}
      {drag.over === laneId(lane.key) ? (
        <div
          className="h-17 shrink-0 rounded-lg bg-alpha-4 shadow-line"
          data-design="board-drop"
        />
      ) : null}
      {canCreate ? (
        <NewTaskRow
          className="h-8 pl-3"
          values={groupValues(field, lane.key) ?? {}}
        />
      ) : null}
    </BoardColumn>
  );
}
