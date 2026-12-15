import { BoardColumn } from "@/components/tasks/board/board-column";

const LANES = [3, 2, 1] as const;

export function BoardSkeleton() {
  return (
    <div
      className="flex min-h-0 flex-1 items-start gap-3 overflow-hidden pt-1.5"
      data-design="board-skeleton"
    >
      {LANES.map((cards, lane) => (
        <BoardColumn key={lane}>
          <span className="flex h-8 items-center px-1">
            <span className="h-2.5 w-20 rounded-tile bg-chip" />
          </span>
          {Array.from({ length: cards }, (_, card) => (
            <span
              className="h-16.5 rounded-lg bg-alpha-4 shadow-card"
              key={card}
            />
          ))}
        </BoardColumn>
      ))}
    </div>
  );
}
