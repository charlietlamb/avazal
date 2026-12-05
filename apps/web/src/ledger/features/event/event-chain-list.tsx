import { useSuspenseQuery } from "@tanstack/react-query";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { EventChainStep } from "@/ledger/features/event/event-chain-step";
import { chainOptions } from "@/ledger/queries/chain-queries";

const eventsLabel = (count: number) =>
  count === 1 ? "1 event" : `${count} events`;

export function EventChainList({
  chainId,
  eventId,
}: {
  readonly chainId: string;
  readonly eventId: string;
}) {
  const { data: chain } = useSuspenseQuery(chainOptions(chainId));
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex h-7 items-center gap-1.5">
        <Icon className="text-icon" glyph={refLinkGlyph} size={12} />
        <TruncatedText className="max-w-32 shrink-0 font-medium text-ink-muted text-label/4.5">
          {chain.key}
        </TruncatedText>
        <TruncatedText className="font-medium text-ink text-label/4.5">
          {chain.title}
        </TruncatedText>
        <div className="grow basis-0" />
        <div className="shrink-0 text-ink-faint text-xs/4">
          {eventsLabel(chain.items.length)}
        </div>
      </div>
      <ol className="relative flex flex-col">
        <div className="absolute top-4 bottom-4 left-2.5 w-px bg-line-strong" />
        {chain.items.map((item) => (
          <li className="relative" key={item.id}>
            <EventChainStep
              chain={chain}
              current={item.id === eventId}
              item={item}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
