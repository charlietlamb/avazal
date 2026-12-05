import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { EventChain } from "@/ledger/api/contract/event";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ChainStateDot } from "@/ledger/features/chains/chain-state-dot";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";

const HEADER = "flex shrink-0 items-center gap-2.5 px-2";

const eventCount = (count: number) =>
  count === 1 ? "1 event" : `${count} events`;

function LogChainCount({ count }: { readonly count: number }) {
  return (
    <div className="ml-auto font-medium text-ink-muted text-xs/4">
      {eventCount(count)}
    </div>
  );
}

export function LogChainHeader({
  chain,
  count,
  first,
}: {
  readonly chain?: EventChain;
  readonly count: number;
  readonly first: boolean;
}) {
  const spacing = first ? "h-10 pt-1" : "h-13 pt-4";
  if (!chain) {
    return (
      <div className={cn(HEADER, spacing)}>
        <div className="font-medium text-ink-muted text-sm/5">
          Not in a chain
        </div>
        <LogChainCount count={count} />
      </div>
    );
  }
  return (
    <Link
      className={cn(
        HEADER,
        spacing,
        "rounded-[7px] outline-none focus-visible:bg-alpha-4"
      )}
      params={{ chainId: chain.id }}
      to="/chains/$chainId"
    >
      <Icon className="text-icon" glyph={refLinkGlyph} size={14} />
      <TruncatedText className="font-medium text-ink text-sm/5">
        {`${chain.key} ${chain.title}`}
      </TruncatedText>
      <div className="flex h-5 shrink-0 items-center gap-1.5 rounded-md bg-chip px-1.5">
        <ChainStateDot state={chain.state} />
        <div className="font-medium text-ink-secondary text-xs/4">
          {STATE_LABEL[chain.state]}
        </div>
      </div>
      <LogChainCount count={count} />
    </Link>
  );
}
