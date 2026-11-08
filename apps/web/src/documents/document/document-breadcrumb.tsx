import type { FileNode } from "@avazal/schema/documents/documents";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, MarkdownLogoIcon } from "@phosphor-icons/react";
import { Fragment } from "react";

export function DocumentBreadcrumb({
  trail,
}: {
  readonly trail: readonly Pick<FileNode, "id" | "name">[];
}) {
  const current = trail.at(-1);
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-2 text-label"
    >
      <MarkdownLogoIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-icon"
      />
      {trail.map((node, index) => (
        <Fragment key={node.id}>
          {index === 0 ? null : (
            <CaretRightIcon
              aria-hidden="true"
              className="size-2.5 shrink-0 text-ink-ghost"
            />
          )}
          <span
            aria-current={node === current ? "page" : undefined}
            className={cn(
              "truncate",
              node === current ? "text-ink" : "text-ink-faint"
            )}
          >
            {node.name}
          </span>
        </Fragment>
      ))}
    </nav>
  );
}
