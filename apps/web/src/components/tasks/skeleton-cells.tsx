import { cn } from "@avazal/ui/lib/utils";

/* Title bar widths from board 06, as a share of the title text lane. */
const TITLE_SHARES = [58, 74, 46, 30, 80, 66, 52, 70] as const;

export const SKELETON_ROWS = TITLE_SHARES.length;

const BAR = "h-2.5 shrink-0 rounded-tile bg-chip";

export function SkeletonTitle({
  check,
  index,
}: {
  readonly check: boolean;
  readonly index: number;
}) {
  const share = TITLE_SHARES[index % SKELETON_ROWS] ?? TITLE_SHARES[0];
  return (
    <span
      className={cn(
        "flex h-8 min-w-0 flex-1 items-center",
        check ? "pl-3.5" : "pl-6"
      )}
      data-design="todo-skeleton"
    >
      {check ? (
        <span className="size-3.5 shrink-0 rounded-full bg-chip" />
      ) : null}
      <span className="flex min-w-0 flex-1 pr-1.5 pl-2.5">
        <span className={BAR} style={{ width: `${share}%` }} />
      </span>
    </span>
  );
}

const LANE_BAR: Readonly<Record<string, (index: number) => number | null>> = {
  assignee: () => 92,
  due: (index) => (index % 3 === 0 ? 44 : null),
};

export function SkeletonLane({
  index,
  lane,
}: {
  readonly index: number;
  readonly lane: string;
}) {
  const width = LANE_BAR[lane]?.(index) ?? null;
  return (
    <span className="flex h-8 w-full items-center px-3">
      {width === null ? null : <span className={BAR} style={{ width }} />}
    </span>
  );
}
