import type { EventView } from "@/ledger/api/contract/event";
import { pullRequestGlyph } from "@/ledger/components/icon/glyphs/chain-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

const countOf = (value: unknown) =>
  typeof value === "number" ? value : undefined;

export function TimelinePullRequest({ event }: { readonly event: EventView }) {
  const additions = countOf(event.data?.additions);
  const deletions = countOf(event.data?.deletions);
  return (
    <div className="mt-2 flex h-9 max-w-105 items-center gap-2.5 self-start rounded-lg px-3 shadow-[inset_0_0_0_1px_var(--color-border)] max-sm:max-w-full">
      <Icon className="text-icon" glyph={pullRequestGlyph} size={13} />
      <TruncatedText className="grow basis-0 font-medium text-ink-body text-label/4.5">
        {event.title}
      </TruncatedText>
      {additions !== undefined && deletions !== undefined ? (
        <span className="shrink-0 font-mono text-ink-faint text-xs/4">
          {`+${additions} −${deletions}`}
        </span>
      ) : null}
    </div>
  );
}
