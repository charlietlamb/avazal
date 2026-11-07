import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export const PREVIEW =
  "flex h-28 shrink-0 flex-col px-4 py-3.5 shadow-[inset_0_-1px_0_var(--color-border-subtle)]";
export const PREVIEW_TITLE =
  "truncate font-semibold text-[13px] text-ink-menu leading-4";
export const PREVIEW_TEXT =
  "line-clamp-2 text-[11px] text-ink-faint leading-3.75";

export function RecentCard({
  badge,
  label,
  mark,
  meta,
  onOpen,
  preview,
  time,
}: {
  readonly badge: number | null;
  readonly label: string;
  readonly mark: ReactNode;
  readonly meta: string | null;
  readonly onOpen: () => void;
  readonly preview: ReactNode;
  readonly time: string | null;
}) {
  return (
    <button
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-[10px] bg-fill-card text-left shadow-card outline-none transition-colors hover:bg-alpha-4",
        FOCUS_RING
      )}
      data-design="recent-card"
      onClick={onOpen}
      type="button"
    >
      {preview}
      <span className="flex h-9 items-center gap-2 px-3.5">
        <span className="flex size-4 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5">
          {mark}
        </span>
        <span className="min-w-0 truncate font-medium text-[13px] text-ink leading-4">
          {label}
        </span>
        {badge === null ? null : (
          <span className="shrink-0 rounded-full bg-alpha-8 px-1.5 font-medium text-[11px] text-ink-body tabular-nums leading-3.5">
            {badge}
          </span>
        )}
        {meta === null ? null : (
          <span className="shrink-0 truncate text-ink-faint text-xs leading-4">
            {meta}
          </span>
        )}
        <span className="flex-1" />
        {time === null ? null : (
          <span className="shrink-0 text-ink-faint text-xs tabular-nums leading-4">
            {time}
          </span>
        )}
      </span>
    </button>
  );
}
