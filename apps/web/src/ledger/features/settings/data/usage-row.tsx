import type { SourceUsage } from "@/ledger/api/contract/workspace";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { Settings } from "@/ledger/features/settings/layout/settings";

const ICON_SIZE: Partial<Record<SourceUsage["kind"], number>> = {
  vercel: 13,
  capy: 16,
};

export function UsageRow({
  source,
  peak,
}: {
  readonly peak: number;
  readonly source: SourceUsage;
}) {
  const share = Math.round((source.count / peak) * 100);

  return (
    <Settings.Item>
      <div className="flex w-5 shrink-0 items-center justify-center">
        <SourceIcon
          className="rounded-xs"
          kind={source.kind}
          size={ICON_SIZE[source.kind] ?? 14}
        />
      </div>
      <TruncatedText className="w-35 shrink font-medium text-ink text-label/4.5">
        {source.name}
      </TruncatedText>
      <div className="flex h-1.5 grow basis-0 overflow-clip rounded-[3px] bg-alpha-4">
        <div
          className="h-1.5 rounded-[3px] bg-ink-muted"
          style={{ width: `round(${share}%, 1px)` }}
        />
      </div>
      <span className="min-w-16 shrink-0 text-right font-features-['tnum'] text-ink-body text-label/4.5">
        {source.count.toLocaleString("en-US")}
      </span>
    </Settings.Item>
  );
}
