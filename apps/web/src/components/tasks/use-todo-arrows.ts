import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import type { RefObject } from "react";
import { chatKeyBlocked } from "@/components/chat/shell/chat-key-blocked";
import { focusCard } from "@/components/tasks/board/board-keys";
import type { TasksContextValue } from "@/components/tasks/tasks-context";
import { useCommandKeys } from "@/keyboard/use-command-keys";
import { focusCell } from "@/tasks/cells/cell-focus";

const PANE = "[data-design='todo-pane']";
const HANDLED = `[data-cell], [data-design='board-card'], ${PANE}`;

const targetIn = (event: KeyboardEvent, selector: string) =>
  event.target instanceof Element && event.target.closest(selector) !== null;

export function useTodoArrows(
  { follow, rows, selected, source }: TasksContextValue,
  sheet: RefObject<HTMLElement | null>
) {
  const title = fieldWithRole(source.fields, "title");
  const focusItem = (scope: HTMLElement, itemId: string) => {
    const table = scope.querySelector("table");
    if (table !== null && title !== undefined) {
      focusCell(itemId, title.id, table);
    } else {
      focusCard(scope, itemId);
    }
  };
  const step = (by: 1 | -1) => {
    const scope = sheet.current;
    const at = rows.findIndex((task) => task.id === selected);
    const target =
      at < 0 ? rows.at(by > 0 ? 0 : -1) : (rows[at + by] ?? rows[at]);
    if (scope === null || target === undefined) {
      return false;
    }
    if (target.id !== selected) {
      follow(target.id);
    }
    focusItem(scope, target.id);
    return true;
  };
  useCommandKeys(
    { "todo.next": () => step(1), "todo.prev": () => step(-1) },
    {
      ignore: (event) => chatKeyBlocked(event) || targetIn(event, HANDLED),
    }
  );
}

export function usePaneArrows(onStep: (delta: number) => void) {
  const step = (delta: number) => {
    onStep(delta);
    return true;
  };
  useCommandKeys(
    { "todo.next": () => step(1), "todo.prev": () => step(-1) },
    {
      ignore: (event) => chatKeyBlocked(event) || !targetIn(event, PANE),
    }
  );
}
