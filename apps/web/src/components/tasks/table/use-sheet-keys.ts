import { fieldWithRole, type Task } from "@avazal/schema/tasks/tasks";
import type { KeyboardEvent } from "react";
import { useMessageJump } from "@/components/tasks/messages/use-message-jump";
import { useTasks } from "@/components/tasks/tasks-context";
import { useItemLinks } from "@/components/tasks/use-item-links";
import { focusCell } from "@/tasks/cells/cell-focus";
import { messageOf } from "@/tasks/links/task-message";

const MOVES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const ROW_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  j: [1, 0],
  k: [-1, 0],
};

const cellOf = (target: EventTarget) => {
  const key = target instanceof HTMLElement ? target.dataset.cell : undefined;
  const at = key?.indexOf(":") ?? -1;
  return key === undefined || at < 0
    ? null
    : { itemId: key.slice(0, at), fieldId: key.slice(at + 1) };
};

const hasSelection = () => (window.getSelection()?.toString() ?? "") !== "";

const shortcutOf = (event: KeyboardEvent): string | null => {
  if (event.altKey) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if (key !== "c" || hasSelection()) {
      return null;
    }
    return event.shiftKey ? "copy-slack" : "copy-avazal";
  }
  if (event.shiftKey) {
    return null;
  }
  return MOVES[event.key] === undefined ? key : event.key;
};

type Command = (task: Task, fieldId: string) => (() => void) | null;

export function useSheetKeys() {
  const { archive, cells, follow, rows, setEditing, source, toggleDone } =
    useTasks(
      "archive",
      "cells",
      "follow",
      "rows",
      "setEditing",
      "source",
      "toggleDone"
    );
  const links = useItemLinks();
  const jump = useMessageJump();
  const title = fieldWithRole(source.fields, "title");
  const move =
    ([down, across]: readonly [number, number]): Command =>
    (task, fieldId) => {
      const row = rows[rows.indexOf(task) + down];
      const column =
        cells[cells.findIndex((field) => field.id === fieldId) + across];
      return row === undefined || column === undefined
        ? null
        : () => {
            focusCell(row.id, column.id);
            if (down !== 0) {
              follow(row.id);
            }
          };
    };
  const archiveAndStep: Command = (task, fieldId) => {
    if (task.work === undefined) {
      return null;
    }
    const at = rows.indexOf(task);
    const next = rows[at + 1] ?? rows[at - 1];
    return () => {
      if (next !== undefined) {
        focusCell(next.id, fieldId);
      }
      archive(task);
    };
  };
  const commands: Readonly<Record<string, Command>> = {
    ...Object.fromEntries(
      Object.entries({ ...MOVES, ...ROW_KEYS }).map(([key, delta]) => [
        key,
        move(delta),
      ])
    ),
    r: (task) =>
      title?.editable === true
        ? () => setEditing({ itemId: task.id, fieldId: title.id })
        : null,
    e: (task) => () => toggleDone(task),
    a: archiveAndStep,
    g: (task) => {
      const message = messageOf(task, source.fields);
      return message === null ? null : () => jump(task, message, false);
    },
    o: (task) => () => links.openInNewTab(task),
    "copy-avazal": (task) => () => links.copyAvazal(task),
    "copy-slack": (task) => () => links.copySlack(task),
  };
  return (event: KeyboardEvent<HTMLElement>) => {
    const cell = cellOf(event.target);
    const task = rows.find((entry) => entry.id === cell?.itemId);
    const shortcut = shortcutOf(event);
    const action =
      cell === null || task === undefined || shortcut === null
        ? null
        : (commands[shortcut]?.(task, cell.fieldId) ?? null);
    if (action !== null) {
      event.preventDefault();
      event.stopPropagation();
      action();
    }
  };
}
