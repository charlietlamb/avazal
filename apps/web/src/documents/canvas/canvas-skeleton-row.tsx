export interface Row {
  readonly kind: "line" | "bullet" | "task" | "heading" | "gap" | "rule";
  readonly width?: number;
}

const BAR = "h-2.5 rounded-xs bg-alpha-8";

export function SkeletonRow({ row }: { readonly row: Row }) {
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
