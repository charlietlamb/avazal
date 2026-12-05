import { pullRequestGlyph } from "@/ledger/components/icon/glyphs/chain-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function ChainPrCard({
  title,
  additions,
  deletions,
}: {
  readonly title: string;
  readonly additions: number;
  readonly deletions: number;
}) {
  return (
    <div className="mt-2 flex h-9 min-w-105 shrink-0 items-center gap-2.5 self-start rounded-md px-3 shadow-[inset_0_0_0_1px_var(--color-border)]">
      <Icon className="text-icon" glyph={pullRequestGlyph} size={13} />
      <div className="grow basis-0 font-medium text-ink-body text-label/4.5">
        {title}
      </div>
      <div className="font-mono text-success text-xs/4">+{additions}</div>
      <div className="font-mono text-destructive text-xs/4">−{deletions}</div>
    </div>
  );
}
