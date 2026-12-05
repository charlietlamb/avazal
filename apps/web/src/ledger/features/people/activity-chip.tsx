import { pullRequestGlyph } from "@/ledger/components/icon/glyphs/people-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function ActivityChip({
  label,
  pullRequest,
}: {
  readonly label: string;
  readonly pullRequest: boolean;
}) {
  return (
    <span className="flex h-5 shrink-0 items-center gap-1.25 rounded-sm bg-alpha-4 px-1.5 shadow-[inset_0_0_0_1px_var(--color-border)]">
      {pullRequest && (
        <Icon className="text-ink-subtle" glyph={pullRequestGlyph} size={11} />
      )}
      <span className="whitespace-pre font-medium text-ink-body text-xs/4">
        {label}
      </span>
    </span>
  );
}
