import type { Inbox } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { Badge } from "@avazal/ui/components/ui/badge";
import { EmptyState } from "@avazal/ui/components/ui/empty-state";
import { shortAge } from "@avazal/ui/lib/relative-time";
import { cn } from "@avazal/ui/lib/utils";
import { statusView } from "./mailbox-status";

export interface InboxViewProps {
  readonly inbox: Inbox;
  readonly now: Date;
  readonly onConnect: () => void;
}

export function InboxView({ inbox, now, onConnect }: InboxViewProps) {
  const hasMailbox = inbox.mailboxes.length > 0;
  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-light text-3xl tracking-tight">Inbox</h1>
        <Button onClick={onConnect} size="sm" variant="outline">
          {hasMailbox ? "Connect another Gmail" : "Connect Gmail"}
        </Button>
      </header>
      {inbox.mailboxes.map((mailbox) => {
        const view = statusView(mailbox.status);
        return view ? (
          <div
            className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-sm"
            data-mailbox={mailbox.id}
            key={mailbox.id}
          >
            <span className="min-w-0 truncate">{mailbox.email ?? "Gmail"}</span>
            <span className="flex shrink-0 items-center gap-2">
              <Badge data-status={mailbox.status}>{view.label}</Badge>
              {view.needsReconnect ? (
                <Button onClick={onConnect} size="sm">
                  Reconnect
                </Button>
              ) : null}
            </span>
          </div>
        ) : null;
      })}
      {inbox.threads.length === 0 ? (
        <EmptyState
          description={
            hasMailbox
              ? "New mail shows up here as soon as it arrives."
              : "Connect Gmail to see your inbox."
          }
          title="No mail yet"
        />
      ) : (
        <ol className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {inbox.threads.map((thread) => (
            <li
              className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] items-baseline gap-4 px-4 py-3 text-sm"
              data-thread={thread.id}
              key={thread.id}
            >
              <span
                className={cn(
                  "truncate",
                  thread.unread ? "font-semibold" : "text-muted-foreground"
                )}
              >
                {thread.from}
              </span>
              <span className="min-w-0 truncate">
                <span className={cn(thread.unread && "font-semibold")}>
                  {thread.subject || "(no subject)"}
                </span>
                <span className="text-muted-foreground"> {thread.snippet}</span>
              </span>
              <time
                className="text-muted-foreground text-xs tabular-nums"
                dateTime={thread.lastMessageAt.toISOString()}
              >
                {shortAge(thread.lastMessageAt, now)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
