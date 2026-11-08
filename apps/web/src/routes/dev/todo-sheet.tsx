import { createFileRoute } from "@tanstack/react-router";
import { TodoSheetPreview } from "@/components/dev/todo-sheet/todo-sheet-preview";
import {
  isTodoSheetBoard,
  type TodoSheetBoard,
} from "@/components/dev/todo-sheet/todo-sheet-scenes";

interface TodoSheetSearch {
  readonly board: TodoSheetBoard;
  readonly item?: string;
}

export const Route = createFileRoute("/dev/todo-sheet")({
  validateSearch: (search: {
    readonly board?: unknown;
    readonly item?: unknown;
  }): TodoSheetSearch => ({
    board: isTodoSheetBoard(search.board) ? search.board : "01-views-open",
    ...(typeof search.item === "string" ? { item: search.item } : {}),
  }),
  component: DevTodoSheetRoute,
});

function DevTodoSheetRoute() {
  const { board } = Route.useSearch();
  return <TodoSheetPreview board={board} key={board} />;
}
