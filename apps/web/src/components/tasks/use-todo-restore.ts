import type { ExternalId } from "@avazal/schema/chat/ids";
import { useCallback } from "react";
import { focusCell } from "@/tasks/cells/cell-focus";
import { rememberTodoPlace, todoPlaces } from "@/tasks/todo-places";

/* Coming back from a message puts the table back where it was: same scroll, same row focused. */
export function useTodoRestore(
  fileId: ExternalId,
  titleId: string | undefined,
  ready: boolean
) {
  return useCallback(
    (node: HTMLTableElement | null) => {
      const place = todoPlaces.get().get(fileId);
      if (node === null || !ready || place?.itemId == null) {
        return;
      }
      node.scrollTop = place.scrollTop;
      if (titleId !== undefined) {
        focusCell(place.itemId, titleId, node);
      }
      rememberTodoPlace(fileId, { ...place, itemId: null, scrollTop: 0 });
    },
    [fileId, titleId, ready]
  );
}
