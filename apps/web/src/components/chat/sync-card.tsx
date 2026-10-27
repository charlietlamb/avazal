import type { SidebarRow, WorkspaceConnection } from "@avazal/schema/chat-api";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { cn } from "@avazal/ui/lib/utils";
import { conversationTitle, isDirect } from "@/chat/chat-directory";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { syncPercent } from "@/chat/workspace-state";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon, SmallCheckIcon } from "@/components/chat/chat-icons";

const MAX_ROWS = 5;

export function SyncCard({
  connection,
  rows,
}: {
  readonly connection: WorkspaceConnection;
  readonly rows: readonly SidebarRow[];
}) {
  const { members } = useChatDirectory();
  const { workspace } = connection;
  const label = PROVIDER_LABEL[workspace.provider];
  const percent = syncPercent(connection, rows);
  const channels = rows
    .filter((row) => !isDirect(row.conversation))
    .slice(0, MAX_ROWS);
  const direct = rows.filter((row) => isDirect(row.conversation));
  return (
    <EmptyState variant="card">
      <EmptyState.Header>
        <EmptyState.Content>
          <div className="flex items-baseline justify-between gap-3">
            <EmptyState.Title>{`Syncing ${workspace.name}`}</EmptyState.Title>
            <span className="text-ink-muted text-xs tabular-nums">
              {percent}%
            </span>
          </div>
          <EmptyState.Description>
            {`${label} limits how fast apps can read history, so recent messages load first. Older history fills in over the next few hours.`}
          </EmptyState.Description>
        </EmptyState.Content>
      </EmptyState.Header>
      <div className="h-1 overflow-hidden rounded-xs bg-border">
        <div
          className="h-1 origin-left rounded-xs bg-ink transition-transform"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <ul className="flex flex-col rounded-md ring-1 ring-border ring-inset">
        {channels.map((row) => {
          const ready = row.conversation.latestMessageAt !== null;
          return (
            <li
              className="flex h-9.5 items-center gap-2.5 border-border border-b px-3"
              key={row.conversation.id}
            >
              <span className="w-3.5 shrink-0 text-ink-faint text-label">
                #
              </span>
              <span
                className={cn(
                  "flex-1 truncate text-label",
                  ready ? "text-ink" : "text-ink-muted"
                )}
              >
                {conversationTitle(row.conversation, members)}
              </span>
              <span
                className={cn(
                  "text-xs",
                  ready ? "text-ink-faint" : "text-ink-subtle"
                )}
              >
                {ready ? "Recent messages ready" : "Waiting"}
              </span>
              <span className="flex w-3 justify-center text-success">
                {ready ? <SmallCheckIcon className="size-3" /> : null}
              </span>
            </li>
          );
        })}
        <li className="flex h-9.5 items-center gap-2.5 px-3">
          <span className="w-3.5 shrink-0 text-ink-faint text-label">@</span>
          <span className="flex-1 text-ink text-label">
            Direct messages · {direct.length}
          </span>
          <span className="text-ink-faint text-xs">Ready</span>
          <span className="flex w-3 justify-center text-success">
            <SmallCheckIcon className="size-3" />
          </span>
        </li>
      </ul>
      {workspace.plan === "free" ? (
        <p className="flex gap-2.5 rounded-md px-3 py-2.5 text-ink-muted text-xs ring-1 ring-border ring-inset">
          <InfoIcon className="size-3.5 shrink-0 text-icon" />
          {workspace.name} is on {label}'s free plan, so Avazal keeps the last
          90 days of messages and files, the same as {label}.
        </p>
      ) : null}
      <p className="text-ink-faint text-xs">You can start using Avazal now.</p>
    </EmptyState>
  );
}
