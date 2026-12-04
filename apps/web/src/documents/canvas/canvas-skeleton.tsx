import { useDelayedFlag } from "@avazal/ui/hooks/use-delayed-flag";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useState } from "react";
import { type Row, SkeletonRow } from "@/documents/canvas/canvas-skeleton-row";

const SKELETON_DELAY_MS = 150;
const HANDOFF_MS = 600;

let lastShownAt = Number.NEGATIVE_INFINITY;

const ROWS: readonly Row[] = [
  { kind: "heading", width: 38 },
  { kind: "line", width: 92 },
  { kind: "line", width: 84 },
  { kind: "line", width: 56 },
  { kind: "gap" },
  { kind: "bullet", width: 44 },
  { kind: "bullet", width: 62 },
  { kind: "task", width: 30 },
  { kind: "gap" },
  { kind: "heading", width: 28 },
  { kind: "line", width: 88 },
  { kind: "line", width: 70 },
  { kind: "rule" },
  { kind: "line", width: 64 },
  { kind: "line", width: 52 },
];

export function CanvasSkeleton() {
  const [continuing] = useState(
    () => performance.now() - lastShownAt < HANDOFF_MS
  );
  const visible = useDelayedFlag(true, SKELETON_DELAY_MS) || continuing;
  useEffect(() => {
    if (!visible) {
      return;
    }
    lastShownAt = performance.now();
    const timer = window.setInterval(() => {
      lastShownAt = performance.now();
    }, HANDOFF_MS / 2);
    return () => window.clearInterval(timer);
  }, [visible]);
  return (
    <div
      aria-hidden="true"
      className={cn(
        "canvas-skeleton flex flex-col gap-1.5 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
        !continuing && "transition-opacity duration-reveal",
        visible ? "opacity-100" : "opacity-0"
      )}
      data-canvas-skeleton
    >
      {ROWS.map((row, index) => (
        <SkeletonRow key={`${row.kind}-${index.toString()}`} row={row} />
      ))}
    </div>
  );
}
