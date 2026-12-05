import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { eventActorName } from "@/ledger/features/chains/chain-event-actor";
import { chainEventPhrase } from "@/ledger/features/chains/chain-event-phrase";
import { timelineStamp } from "@/ledger/features/chains/chain-time";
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
        <div className="font-medium text-ink-muted text-label/4.5">
          {chain.key}
        </div>
        <div className="truncate font-medium text-ink text-label/4.5">
          {chain.title}
        </div>
        <div className="grow basis-0" />
        <div className="shrink-0 text-ink-faint text-xs/4">
          {eventsLabel(chain.items.length)}
        </div>
      </div>
      <div className="flex flex-col">
        {chain.items.map((item) => {
          const current = item.id === eventId;
          return (
            <Link
              aria-current={current ? "true" : undefined}
              className={cn(
                "flex h-7.5 shrink-0 cursor-default items-center gap-2.5 rounded-[7px] px-2 text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
                current && "bg-alpha-4"
              )}
              key={item.id}
              search={({ view, ...prev }) => ({
                ...prev,
                open: item.id,
                view: view === "chains" ? view : undefined,
              })}
              to="/"
            >
              <div
                className={cn(
                  "w-18 shrink-0 font-mono text-xs/4",
                  current ? "text-ink-muted" : "text-ink-faint"
                )}
              >
                {timelineStamp(item.occurredAt)}
              </div>
              <div
                className={cn(
                  "shrink-0 font-medium",
                  current ? "text-ink" : "text-ink-body"
                )}
              >
                {eventActorName(item)}
              </div>
              <div className="truncate text-ink-muted">
                {chainEventPhrase(item, chain)
                  .map((segment) => segment.text)
                  .join(" ")}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
