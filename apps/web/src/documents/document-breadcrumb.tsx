import type { FileNode } from "@avazal/schema/documents";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, MarkdownLogoIcon } from "@phosphor-icons/react";

export function DocumentBreadcrumb({
  trail,
}: {
  readonly trail: readonly Pick<FileNode, "id" | "name">[];
}) {
  const current = trail.at(-1);
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1.5 text-label"
    >
      <MarkdownLogoIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-icon"
      />
      <span className="text-ink-subtle">Files</span>
      {trail.map((node) => (
        <span className="flex min-w-0 items-center gap-1.5" key={node.id}>
          <CaretRightIcon
            aria-hidden="true"
            className="size-3 shrink-0 text-ink-ghost"
          />
          <span
            aria-current={node === current ? "page" : undefined}
            className={cn(
              "truncate",
              node === current ? "text-ink" : "text-ink-subtle"
            )}
          >
            {node.name}
          </span>
        </span>
      ))}
    </nav>
  );
}
