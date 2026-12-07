import { liftToastsAbove } from "@avazal/ui/lib/notifications/toast-host";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { IconButton } from "@/ledger/components/controls/icon-button";
import {
  chevronDownGlyph,
  chevronUpGlyph,
  closeGlyph,
  expandGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { EventActions } from "@/ledger/features/event/event-actions";
import { EventChain } from "@/ledger/features/event/event-chain";
import { EventFields } from "@/ledger/features/event/event-fields";
import { EventHeading } from "@/ledger/features/event/event-heading";
import { EventMessage } from "@/ledger/features/event/event-message";
import { EventSuggestions } from "@/ledger/features/event/event-suggestions";
import { eventKind } from "@/ledger/features/event/event-title";
import { useEventPane } from "@/ledger/features/log/use-event-pane";
import { eventOptions } from "@/ledger/queries/log-queries";

export function LogEventPane({ eventId }: { readonly eventId: string }) {
  const pane = useEventPane(eventId);
  const { data: event } = useSuspenseQuery(eventOptions(eventId, pane.listed));
  const source = pane.sourceOf(event);
  return (
    <aside aria-label="Event" className="flex h-full w-full flex-col bg-panel">
      <header className="flex h-13 shrink-0 items-center gap-0.5 pr-3 pl-5 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]">
        <SourceIcon className="mr-2" kind={source.kind} size={14} />
        <TruncatedText className="font-medium text-ink text-label/4.5">
          {eventKind(event)}
        </TruncatedText>
        <div className="grow basis-0" />
        <IconButton
          aria-label="Previous event"
          disabled={!pane.previous}
          glyph={chevronUpGlyph}
          onClick={pane.previous}
          size={14}
        />
        <IconButton
          aria-label="Next event"
          disabled={!pane.next}
          glyph={chevronDownGlyph}
          onClick={pane.next}
          size={14}
        />
        <div className="mx-1 h-3.5 w-px shrink-0 bg-line-strong" />
        <IconButton
          aria-label="Open event"
          glyph={expandGlyph}
          nativeButton={false}
          render={<Link params={{ eventId }} to="/events/$eventId" />}
          size={14}
        />
        <IconButton
          aria-label="Close"
          glyph={closeGlyph}
          onClick={pane.close}
          size={14}
        />
      </header>
      <div className="flex min-h-0 grow basis-0 flex-col gap-6 overflow-y-auto px-6 pt-6 pb-5">
        <EventHeading
          className="text-page/6.5 tracking-[-0.01em]"
          event={event}
        />
        <EventMessage event={event} />
        {source.kind === "slack" && event.text ? null : (
          <div className="flex flex-col">
            <EventFields event={event} />
          </div>
        )}
        <EventChain event={event} listed={pane.listed} />
        <EventSuggestions event={event} />
      </div>
      <footer
        className="flex min-h-14 shrink-0 items-center px-5 py-3 shadow-[inset_0_0.5px_0_var(--color-border-subtle)]"
        ref={liftToastsAbove}
      >
        <EventActions event={event} source={source} />
      </footer>
    </aside>
  );
}
