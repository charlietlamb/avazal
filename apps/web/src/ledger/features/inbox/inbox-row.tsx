import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { InboxAvatar } from "@/ledger/features/inbox/inbox-avatar";
import { causePhrase } from "@/ledger/features/inbox/inbox-phrase";
import { InboxPlace } from "@/ledger/features/inbox/inbox-place";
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
  const quiet = !item.unread || item.stage !== "needsYou";
  return (
    <Link
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex shrink-0 cursor-default flex-col gap-1.5 rounded-md px-(--inbox-row-padding) py-1.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
        selected && "bg-selected hover:bg-selected",
        item.stage === "done" && "opacity-50"
      )}
      replace
      search={{ open: item.ask }}
      to="/inbox"
    >
      <span className="flex items-center gap-2.5">
        <TruncatedText
          className={cn(
            "grow basis-0 text-sm/5",
            item.unread ? "font-medium text-ink" : "text-ink-secondary"
          )}
        >
          {item.title}
        </TruncatedText>
        <span
          className={cn(
            "shrink-0 text-xs/4 tabular-nums",
            selected ? "text-ink-muted" : "text-ink-faint"
          )}
        >
          {shortAge(item.lastAskedAt)}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <InboxAvatar face={view.face} />
        <span
          className={cn(
            "min-w-0 truncate text-label/4.5",
            quiet ? "text-ink-muted" : "text-ink-body"
          )}
        >
          {causePhrase(view)}
        </span>
        <InboxPlace view={view} />
      </span>
    </Link>
  );
}
