import type { LabelColor, LabelPreviewMatch } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { LABEL_COLORS } from "@/mail/label-colors";

export function LabelPreviewRow({
  color,
  match,
}: {
  readonly color: LabelColor;
  readonly match: LabelPreviewMatch;
}) {
  const percent = Math.round(match.probability * 100);
  return (
    <li className="flex items-center gap-4 rounded-md px-2.5 py-2">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13px] text-ink leading-[18px]">
          {match.subject || "(no subject)"}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {match.from}
        </span>
      </span>
      <span
        className="flex shrink-0 items-center gap-2"
        title={`${percent}% match`}
      >
        <span className="h-1 w-12 overflow-hidden rounded-full bg-alpha-8">
          <span
            className={cn(
              "block h-full rounded-full",
              LABEL_COLORS[color].fill
            )}
            style={{ width: `${percent}%` }}
          />
        </span>
        <span className="w-8 text-right text-ink-muted text-xs tabular-nums leading-4">
          {percent}%
        </span>
      </span>
    </li>
  );
}
