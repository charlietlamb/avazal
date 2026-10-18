import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type { ReactNode } from "react";
import "@avazal/ui/lib/css-variables";
import { SURFACE_BODY, SURFACE_FRAME, SURFACE_HEAD } from "@avazal/ui/lib/surface";
import { cn } from "@avazal/ui/lib/utils";

const COLUMNS =
  "grid grid-cols-[var(--data-table-columns)] items-center gap-4 px-4";

export function DataTable({
  children,
  className,
  columns,
  label,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly columns: string;
  readonly label: string;
}) {
  return (
    <div
      aria-label={label}
      className={cn(SURFACE_FRAME, className)}
      role="table"
      style={{ "--data-table-columns": columns }}
    >
      {children}
    </div>
  );
}

export function DataTableHead({
  headings,
}: {
  readonly headings: readonly ReactNode[];
}) {
  return (
    <div role="rowgroup">
      <div
        className={cn(COLUMNS, SURFACE_HEAD, "skeleton-static")}
        role="row"
      >
        {headings.map((heading, column) => (
          <span
            className="min-w-0 truncate"
            key={`column-${column satisfies number}`}
            role="columnheader"
          >
            {heading}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DataTableBody({ children }: { readonly children: ReactNode }) {
  return (
    <div className={SURFACE_BODY} role="rowgroup">
      {children}
    </div>
  );
}

export function DataTableRow({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className={cn(
        COLUMNS,
        "h-9 border-border border-b text-label last:border-b-0"
      )}
      role="row"
    >
      {children}
    </div>
  );
}

export function DataTableCell({
  className,
  render,
  ...props
}: useRender.ComponentProps<"span">) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      { className: cn("min-w-0", className), role: "cell" },
      props
    ),
    render,
  });
}
