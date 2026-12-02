import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  EMPTY_VALUE,
  type FieldValue,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { type DragEvent, useState } from "react";
import { useTasks } from "@/components/tasks/tasks-context";
import { groupValues } from "@/tasks/views/group-value";

interface Drag {
  readonly from: string;
  readonly itemId: ExternalId;
  readonly over: string | null;
}

export const laneId = (key: string | null) => key ?? "";

const laneValue = (
  field: TaskField,
  key: string | null
): FieldValue | undefined =>
  key === null ? EMPTY_VALUE : groupValues(field, key)?.[field.id];

const leaves = (event: DragEvent<HTMLElement>) =>
  !(
    event.relatedTarget instanceof Node &&
    event.currentTarget.contains(event.relatedTarget)
  );

/* Cards move between lanes by setting the lane's value on the board field. */
export function useBoardDrag(field: TaskField | undefined) {
  const { save } = useTasks("save");
  const [drag, setDrag] = useState<Drag | null>(null);
  const movable = field?.editable === true && field.type._tag !== "Agent";
  const card = (itemId: ExternalId, key: string | null) =>
    movable
      ? {
          draggable: true,
          onDragEnd: () => setDrag(null),
          onDragStart: (event: DragEvent<HTMLElement>) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", itemId);
            setDrag({ itemId, from: laneId(key), over: null });
          },
        }
      : {};
  const lane = (key: string | null) => {
    const id = laneId(key);
    return {
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (leaves(event)) {
          setDrag((current) =>
            current?.over === id ? { ...current, over: null } : current
          );
        }
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (drag === null || drag.from === id) {
          return;
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (drag.over !== id) {
          setDrag({ ...drag, over: id });
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        const value = field === undefined ? undefined : laneValue(field, key);
        if (drag !== null && field !== undefined && value !== undefined) {
          save(drag.itemId, field.id, value);
        }
        setDrag(null);
      },
    };
  };
  return {
    card,
    dragging: drag?.itemId ?? null,
    lane,
    over: drag?.over ?? null,
  };
}
