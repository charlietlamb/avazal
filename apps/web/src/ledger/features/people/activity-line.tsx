import type { ReactNode } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { ticketGlyph } from "@/ledger/components/icon/glyphs/people-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { sourceOfEvent } from "@/ledger/features/log/event-source";
import { ActivityChip } from "@/ledger/features/people/activity-chip";
import { describeEvent } from "@/ledger/features/people/describe-event";
import { TruncatedMessage } from "@/ledger/features/timeline/truncated-message";
import { clockTime } from "@/ledger/lib/format-time";

export const ACTIVITY_ROW =
  "flex h-8.5 w-full shrink-0 items-center rounded-compact px-2 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4";

export function ActivityLine({
  event,
  children,
}: {
  readonly event: EventView;
  readonly children?: ReactNode;
}) {
  const { verb, chip, text, ticket } = describeEvent(event);
  return (
    <>
      <span className="w-13 shrink-0 font-mono text-ink-faint text-xs/4">
        {clockTime(event.occurredAt)}
      </span>
      <span className="flex w-7 shrink-0 items-center">
        <SourceIcon kind={sourceOfEvent(event).kind} size={14} />
      </span>
      <span className="flex min-w-0 grow basis-0 items-center gap-1.5 overflow-clip">
        <span className="whitespace-pre text-ink-body text-label/4.5">
          {verb}
        </span>
        {chip && <ActivityChip {...chip} />}
        {text && (
          <TruncatedMessage
            className="grow basis-0 text-ink-body text-label/4.5"
            text={text}
          />
        )}
        {children}
      </span>
      <span className="flex w-37.5 shrink-0 items-center justify-end gap-1.5">
        {ticket && (
          <>
            <Icon className="text-icon" glyph={ticketGlyph} size={12} />
            <span className="font-medium text-ink-muted text-xs/4">
              {ticket}
            </span>
          </>
        )}
      </span>
    </>
  );
}
