import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { EventChain } from "@/ledger/api/contract/event";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";

const HEADER = "flex shrink-0 items-center gap-2 px-2";

const eventCount = (count: number) =>
  count === 1 ? "1 event" : `${count} events`;

function LogChainCount({ count }: { readonly count: number }) {
  return (
    <div className="ml-auto shrink-0 pl-3 text-ink-faint text-xs/4">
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
        "rounded-[7px] outline-none transition-colors duration-enter ease-out hover:bg-alpha-4 focus-visible:bg-alpha-4"
      )}
      params={{ chainId: chain.id }}
      to="/chains/$chainId"
    >
      <ChainStateIcon state={chain.state} />
      <TruncatedText className="font-medium text-ink text-sm/5">
        {chain.title}
      </TruncatedText>
      <div className="shrink-0 font-mono text-ink-faint text-xs/4">
        {chain.key}
      </div>
      <LogChainCount count={count} />
    </Link>
  );
}
