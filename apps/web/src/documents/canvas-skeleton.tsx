import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useState } from "react";
import { useAfter } from "@/documents/use-after";

const SKELETON_DELAY_MS = 150;
const HANDOFF_MS = 600;

let lastShownAt = Number.NEGATIVE_INFINITY;

interface Row {
  readonly kind: "line" | "bullet" | "task" | "heading" | "gap" | "rule";
  readonly width?: number;
}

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

const BAR = "h-2.5 rounded-xs bg-alpha-8";

function SkeletonRow({ row }: { readonly row: Row }) {
  if (row.kind === "gap" || row.kind === "rule") {
    return row.kind === "gap" ? (
      <div className="h-3" />
    ) : (
      <div className="flex h-6 items-center">
        <div className="h-px w-full bg-border-subtle" />
      </div>
    );
  }
  const width = { width: `${row.width ?? 0}%` };
  if (row.kind === "heading") {
    return (
      <div className="flex h-8.5 items-center">
        <div className="h-3.5 rounded-xs bg-alpha-8" style={width} />
      </div>
    );
  }
  return (
    <div className="flex h-5.5 items-center gap-2.5">
      {row.kind === "bullet" ? (
        <div className="ml-1 size-1 shrink-0 rounded-full bg-alpha-8" />
      ) : null}
      {row.kind === "task" ? (
        <div className="size-3 shrink-0 rounded-tile shadow-line" />
      ) : null}
      <div className={BAR} style={width} />
    </div>
  );
}

export function CanvasSkeleton() {
  const [continuing] = useState(
    () => performance.now() - lastShownAt < HANDOFF_MS
  );
  const visible = useAfter(SKELETON_DELAY_MS) || continuing;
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
        !continuing && "transition-opacity duration-200",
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
