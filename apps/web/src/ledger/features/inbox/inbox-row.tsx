import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { InboxAvatar } from "@/ledger/features/inbox/inbox-avatar";
import { InboxSentence } from "@/ledger/features/inbox/inbox-sentence";
import { shortAge } from "@/ledger/lib/age";
import type { InboxView } from "@/ledger/queries/compose-inbox";

export function InboxRow({
  view,
  selected,
}: {
  readonly view: InboxView;
  readonly selected: boolean;
}) {
  const { item } = view;
  return (
    <Link
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex shrink-0 cursor-default gap-3 rounded-[10px] px-(--inbox-row-padding) pt-2.5 pb-2.75 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
        selected && "bg-selected hover:bg-selected",
        item.stage === "done" && "opacity-50"
      )}
      replace
      search={{ open: item.ask }}
      to="/inbox"
    >
      <InboxAvatar face={view.face} placeKind={view.placeKind} />
      <span className="flex min-w-0 grow basis-0 flex-col gap-0.75">
        <span className="flex items-baseline gap-3">
          <TruncatedText
            className={cn(
              "grow basis-0 text-label/5",
              item.unread ? "font-medium text-ink" : "text-ink-body"
            )}
          >
            {item.title}
          </TruncatedText>
          <span
            className={cn(
              "shrink-0 text-xs/5 tabular-nums",
              item.unread || selected ? "text-ink-muted" : "text-ink-faint"
            )}
          >
            {shortAge(item.lastAskedAt)}
          </span>
        </span>
        <span className="truncate text-ink-muted text-xs/4">
          <InboxSentence view={view} />
        </span>
      </span>
    </Link>
  );
}
