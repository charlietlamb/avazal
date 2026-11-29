import { createFileRoute } from "@tanstack/react-router";
import { searchStrings } from "@/components/dev/dev-states";
import { TodoSheetPreview } from "@/components/dev/todo-sheet/todo-sheet-preview";
import { isTodoSheetBoard } from "@/components/dev/todo-sheet/todo-sheet-scenes";

export const Route = createFileRoute("/dev/todo-sheet")({
  validateSearch: (search: {
    readonly board?: unknown;
    readonly item?: unknown;
  }) => searchStrings(search, ["board", "item"]),
  component: DevTodoSheetRoute,
});

function DevTodoSheetRoute() {
  const { board } = Route.useSearch();
  const shown = isTodoSheetBoard(board) ? board : "01-views-open";
  return <TodoSheetPreview board={shown} key={shown} />;
}
