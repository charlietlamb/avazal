import { CheckIcon } from "@/components/mail/nav-icons";

export function ActionToast({
  onUndo,
  subject,
  title,
}: {
  readonly onUndo: () => void;
  readonly subject: string;
  readonly title: string;
}) {
  return (
    <div aria-live="polite" className="contents" role="status">
      <CheckIcon className="size-[15px] shrink-0 text-icon" />
      <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-4">
        <span className="shrink-0 font-medium text-ink-secondary">{title}</span>
        <span className="truncate text-ink-muted">{subject}</span>
      </p>
      <button
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2 text-[13px] text-ink-secondary leading-4 outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30"
        onClick={onUndo}
        type="button"
      >
        Undo
        <span className="flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-chip px-1 text-[10px] text-ink-muted leading-3">
          Z
        </span>
      </button>
    </div>
  );
}
