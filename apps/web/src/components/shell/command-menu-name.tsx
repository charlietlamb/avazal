import { PALETTE_NAME, PALETTE_SELECTED_NAME } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { matchSpan } from "@/command-menu/menu-score";

export function CommandMenuName({
  label,
  query,
  unread,
}: {
  readonly label: string;
  readonly query: string;
  readonly unread: boolean;
}) {
  const span = matchSpan(label, query);
  if (span === null) {
    return (
      <span
        className={cn(
          PALETTE_NAME,
          unread
            ? "font-semibold text-ink"
            : cn("text-ink-menu", PALETTE_SELECTED_NAME)
        )}
      >
        {label}
      </span>
    );
  }
  return (
    <span className={cn(PALETTE_NAME, "text-ink-muted")}>
      {label.slice(0, span.start)}
      <span className="font-semibold text-ink">
        {label.slice(span.start, span.end)}
      </span>
      {label.slice(span.end)}
    </span>
  );
}
