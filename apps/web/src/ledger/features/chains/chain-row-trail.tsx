import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

const iconSize = (kind: SourceKind) => (kind === "vercel" ? 11 : 12);

export function ChainRowTrail({
  anchor,
  chainKey,
  sources,
}: {
  readonly anchor: SourceKind | undefined;
  readonly chainKey: string;
  readonly sources: readonly SourceKind[];
}) {
  const others = sources.filter((kind) => kind !== anchor);
  return (
    <div className="flex min-w-0 items-center gap-2.5 max-sm:hidden">
      <div className="flex min-w-0 items-center gap-1">
        {anchor ? <SourceIcon kind={anchor} size={iconSize(anchor)} /> : null}
        <TruncatedText className="text-ink-faint text-xs/4 tabular-nums">
          {chainKey}
        </TruncatedText>
      </div>
      {others.map((kind) => (
        <SourceIcon
          className="shrink-0 rounded-[3px]"
          key={kind}
          kind={kind}
          size={iconSize(kind)}
        />
      ))}
    </div>
  );
}
