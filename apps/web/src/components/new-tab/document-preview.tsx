import type { Document } from "@avazal/schema/documents/documents";
import { cn } from "@avazal/ui/lib/utils";
import {
  PREVIEW,
  PREVIEW_TEXT,
  PREVIEW_TITLE,
} from "@/components/new-tab/recent-card";

const OPEN_TASK = /^\s*[-*] \[ \] (.+)$/m;
const SKIPPED = /^\s*(#|[-*+] \[|>|```|\||---)/;
const MARKUP = /[*_`~]|\[([^\]]*)\]\([^)]*\)|^\s*[-*+]\s+|^\s*\d+\.\s+/g;

export const documentExcerpt = (markdown: string) =>
  markdown
    .split("\n")
    .filter((line) => line.trim() !== "" && !SKIPPED.test(line))
    .map((line) => line.replace(MARKUP, "$1").trim())
    .join(" ");

export const openTask = (markdown: string) =>
  OPEN_TASK.exec(markdown)?.[1]?.trim() ?? null;

export function DocumentPreview({
  document,
}: {
  readonly document: Document | undefined;
}) {
  const markdown = document?.draft?.markdown ?? document?.markdown ?? "";
  const task = openTask(markdown);
  return (
    <span className={cn(PREVIEW, "gap-1.5")}>
      {document === undefined ? null : (
        <>
          <span className={PREVIEW_TITLE}>{document.node.name}</span>
          <span className={PREVIEW_TEXT}>{documentExcerpt(markdown)}</span>
          {task === null ? null : (
            <span className="flex min-w-0 items-center gap-1.5 pt-0.5">
              <span className="size-2.5 shrink-0 rounded-[3px] shadow-[inset_0_0_0_1px_var(--color-ink-subtle)]" />
              <span className="truncate text-[11px] text-ink-faint leading-3.5">
                {task}
              </span>
            </span>
          )}
        </>
      )}
    </span>
  );
}
