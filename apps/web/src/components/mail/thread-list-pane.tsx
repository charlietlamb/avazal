import { useSuspenseQuery } from "@tanstack/react-query";
import { ComposeDraftRow } from "@/components/mail/compose-draft-row";
import { InboxTabs } from "@/components/mail/inbox-tabs";
import { ThreadRow } from "@/components/mail/thread-row";
import { composeListQuery, viewThreadsQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";
import { type ViewId, viewById } from "@/mail/views";

const EMPTY_LABELS: Partial<Record<ViewId, string>> = {
  "needs-reply": "Nothing needs a reply",
  waiting: "Not waiting on anyone",
  updates: "No updates",
};

export function ThreadListPane({ view }: { readonly view: ViewId }) {
  const { data: threads } = useSuspenseQuery(viewThreadsQuery(view));
  const { data: compose } = useSuspenseQuery(composeListQuery);
  const { threadId, draftId } = useMailRoute();
  const { state } = useMailUi();
  const definition = viewById(view);
  const selected = threadId ?? state.cursor;
  const drafts = view === "drafts" ? compose : [];
  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-border border-r">
      <header className="flex h-12 shrink-0 items-center gap-1 border-border border-b px-3">
        {definition.kind === "tab" ? (
          <InboxTabs view={view} />
        ) : (
          <h2 className="px-2.5 font-medium text-[13px] text-ink leading-4">
            {definition.label}
          </h2>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5">
        {drafts.map((draft) => (
          <ComposeDraftRow
            draft={draft}
            key={draft.id}
            selected={draft.id === draftId}
          />
        ))}
        {threads.length + drafts.length === 0 ? (
          <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
            {EMPTY_LABELS[view] ?? "Nothing here"}
          </p>
        ) : null}
        {threads.map((thread) => (
          <ThreadRow
            key={thread.id}
            selected={thread.id === selected}
            thread={thread}
            view={view}
          />
        ))}
      </div>
    </aside>
  );
}
