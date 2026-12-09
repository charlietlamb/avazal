import { toast } from "@avazal/ui/components/toast/show-toast";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@/ledger/components/controls/button";
import { doneGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { InboxAvatar } from "@/ledger/features/inbox/inbox-avatar";
import { causePhrase, placeLabel } from "@/ledger/features/inbox/inbox-phrase";
import { InboxSentence } from "@/ledger/features/inbox/inbox-sentence";
import { shortAge } from "@/ledger/lib/age";
import type { InboxView } from "@/ledger/queries/compose-inbox";
import { inboxKeys, markMutation } from "@/ledger/queries/inbox-queries";

export function ClearedInboxRow({
  view,
  selected,
}: {
  readonly view: InboxView;
  readonly selected: boolean;
}) {
  const { item } = view;
  const cause = item.cause;
  const client = useQueryClient();
  const undo = useMutation({
    ...markMutation(),
    onSuccess: () => client.invalidateQueries({ queryKey: inboxKeys.all }),
    onError: () => {
      toast.error({ title: "Couldn't undo it" });
      return client.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
  const reason =
    item.kind === "reply" &&
    cause?._tag === "resolved" &&
    cause.by === "answered"
      ? `you replied in ${placeLabel(item)}`
      : causePhrase(view);
  return (
    <div className="flex shrink-0 items-center gap-3 rounded-[10px] px-(--inbox-row-padding) py-2.5">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-alpha-5">
        <Icon className="text-success" glyph={doneGlyph} size={11} />
      </span>
      <Link
        aria-current={selected ? "true" : undefined}
        className="flex min-w-0 grow flex-col gap-0.5 rounded-sm focus-visible:outline"
        replace
        search={{ open: item.ask }}
        to="/inbox"
      >
        <TruncatedText className="text-ink-muted text-label/5 line-through decoration-ink-faint">
          {item.title}
        </TruncatedText>
        <span className="truncate text-ink-muted text-xs/4">
          Cleared · {reason}
        </span>
      </Link>
      {item.kind === "reply" &&
      cause?._tag === "resolved" &&
      cause.by !== "answered" ? (
        <Button
          className="h-6 shrink-0 rounded-md px-2 font-medium text-xs/4"
          disabled={undo.isPending}
          onClick={() =>
            undo.mutate({
              ask: item.ask,
              mark: "kept",
              keptSeq: cause.event.seq,
            })
          }
          variant="outline"
        >
          Undo
        </Button>
      ) : null}
    </div>
  );
}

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
        selected && "bg-selected hover:bg-selected"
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
