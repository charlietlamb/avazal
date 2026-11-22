import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";

const HEADING =
  "flex h-7 items-center gap-1.5 px-2 font-medium text-ink-muted text-xs";

function HeadingText({
  count,
  label,
}: {
  readonly count?: number;
  readonly label: string;
}) {
  return (
    <>
      <span className="truncate">{label}</span>
      {count === undefined ? null : (
        <span className="text-ink-faint tabular-nums">{count}</span>
      )}
    </>
  );
}

export function SidebarSectionHeading({
  count,
  folded,
  label,
  onToggle,
}: {
  readonly count?: number;
  readonly folded: boolean;
  readonly label: string;
  readonly onToggle?: () => void;
}) {
  if (onToggle === undefined) {
    return (
      <h2 className={HEADING}>
        <HeadingText count={count} label={label} />
      </h2>
    );
  }
  return (
    <h2>
      <button
        aria-expanded={!folded}
        className={cn(
          HEADING,
          "group/heading w-full rounded-sm outline-none hover:text-ink-secondary",
          FOCUS_RING
        )}
        onClick={onToggle}
        type="button"
      >
        <HeadingText count={count} label={label} />
        <CaretRightIcon
          aria-hidden="true"
          className={cn(
            "size-2.5 shrink-0 text-ink-faint group-hover/heading:text-ink-muted",
            !folded && "rotate-90"
          )}
          weight="bold"
        />
      </button>
    </h2>
  );
}
