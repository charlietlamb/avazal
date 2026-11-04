import { cn } from "@avazal/ui/lib/utils";

/* Widths and gaps from Paper "Todo sheet" T5, so the loading rows read as varied text. */
const ROWS = [
  [420, 1, 1, 1],
  [372, 1, 1, 1],
  [250, 0, 1, 1],
  [330, 1, 1, 0],
  [398, 1, 1, 1],
  [296, 0, 1, 1],
  [350, 1, 1, 1],
  [280, 0, 1, 1],
  [210, 1, 1, 1],
  [240, 0, 1, 0],
  [300, 1, 0, 1],
  [322, 1, 1, 1],
  [286, 0, 1, 0],
  [150, 1, 0, 0],
  [196, 0, 1, 1],
  [338, 0, 1, 1],
] as const;

export const SKELETON_ROWS = ROWS.length;

const LANE_BARS: Readonly<Record<string, readonly [number, number, number]>> = {
  due: [1, 40, 10],
  priority: [2, 52, 10],
  message: [3, 64, 20],
};

function Bar({
  height,
  width,
}: {
  readonly height: number;
  readonly width: number;
}) {
  return (
    <span
      className="shrink-0 rounded-tile bg-alpha-4"
      data-design="todo-skeleton"
      style={{ width, height }}
    />
  );
}

export function SkeletonTitle({
  check,
  index,
}: {
  readonly check: boolean;
  readonly index: number;
}) {
  const [width] = ROWS[index % ROWS.length] ?? ROWS[0];
  return (
    <span className="flex h-full min-w-0 flex-1 items-center gap-2.5 overflow-hidden pr-2 pl-6">
      {check ? (
        <span className="size-3.5 shrink-0 rounded-full bg-alpha-4" />
      ) : null}
      <Bar height={10} width={width} />
    </span>
  );
}

export function SkeletonLane({
  index,
  lane,
  last,
}: {
  readonly index: number;
  readonly lane: string;
  readonly last: boolean;
}) {
  const row = ROWS[index % ROWS.length] ?? ROWS[0];
  const bar = LANE_BARS[lane];
  const shown = bar === undefined || row[bar[0]] === 1;
  return (
    <span
      className={cn(
        "flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden pl-3",
        last ? "pr-6" : "pr-3"
      )}
    >
      {lane === "assignee" ? (
        <>
          <Bar height={18} width={18} />
          <Bar height={10} width={84} />
        </>
      ) : null}
      {bar !== undefined && shown ? (
        <Bar height={bar[2]} width={bar[1]} />
      ) : null}
    </span>
  );
}
