import type { TaskField } from "@avazal/schema/tasks/tasks";
import { boardKeys } from "@/components/tasks/board/board-keys";
import { BoardLane } from "@/components/tasks/board/board-lane";
import { BoardSkeleton } from "@/components/tasks/board/board-skeleton";
import { useBoardDrag } from "@/components/tasks/board/use-board-drag";
import { TODO_SCROLLER } from "@/components/tasks/messages/use-message-jump";
import { useTasks } from "@/components/tasks/tasks-context";
import type { BoardLane as Lane } from "@/tasks/views/board-lanes";
import { takesNewItems } from "@/tasks/views/list-views";

export function TaskBoard({
  field,
  fields,
  lanes,
  loading,
}: {
  readonly field: TaskField | undefined;
  readonly fields: readonly TaskField[];
  readonly lanes: readonly Lane[];
  readonly loading: boolean;
}) {
  const { source, tab } = useTasks("source", "tab");
  const drag = useBoardDrag(field);
  if (loading) {
    return <BoardSkeleton />;
  }
  const canCreate =
    source.capabilities.create &&
    takesNewItems(tab) &&
    fields.some((entry) => entry.role === "title");
  return (
    <section
      aria-label={source.title}
      className="flex min-h-0 flex-1 items-start gap-3 overflow-auto pt-1.5 [scrollbar-width:none]"
      data-design={TODO_SCROLLER}
    >
      {lanes.map((lane) => (
        <BoardLane
          canCreate={canCreate}
          drag={drag}
          field={field}
          fields={fields}
          key={lane.key ?? ""}
          lane={lane}
          onCardKey={boardKeys(lanes)}
        />
      ))}
    </section>
  );
}
