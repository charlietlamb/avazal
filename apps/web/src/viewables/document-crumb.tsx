export const DOCUMENT_BAR = "h-12 pr-3 pl-4";

/* Paper W1 · A: the workspace the document lives in, ahead of its title in the bar. */
export function DocumentCrumb({
  workspaceName,
}: {
  readonly workspaceName: string | null;
}) {
  return workspaceName === null ? null : (
    <span className="flex min-w-0 shrink-[2] items-center gap-2 text-ink-muted text-label">
      <span className="truncate" data-document-workspace="">
        {workspaceName}
      </span>
      <span aria-hidden className="text-ink-ghost">
        /
      </span>
    </span>
  );
}
