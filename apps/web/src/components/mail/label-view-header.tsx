import type { SmartLabel } from "@avazal/schema/mail-ai";
import { Link } from "@tanstack/react-router";
import { LabelDot } from "@/components/mail/label-dot";

export function LabelViewHeader({
  label,
}: {
  readonly label: SmartLabel | null;
}) {
  if (label === null) {
    return null;
  }
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 pl-1">
      <LabelDot color={label.color} />
      <h2 className="shrink-0 font-medium text-[13px] text-ink leading-4">
        {label.name}
      </h2>
      <p className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
        {label.description}
      </p>
      <Link
        className="shrink-0 rounded-md px-1.5 py-1 text-ink-muted text-xs leading-4 hover:text-ink"
        search={{ edit: label.id }}
        to="/settings/labels"
      >
        Edit
      </Link>
    </div>
  );
}
