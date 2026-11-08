import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { conversationTitle, isDirect } from "@/chat/directory/chat-directory";
import {
  HISTORY_OPTIONS,
  historySpan,
} from "@/chat/messages/history/history-depth";
import { useWorkspaceActions } from "@/chat/workspace/use-workspace-actions";
import { syncPercent } from "@/chat/workspace/workspace-state";
import { SmallCheckIcon } from "@/components/chat/chat-icons";
import { SyncBar } from "@/components/chat/connect/sync-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ChatArt } from "@/components/shell/empty-art";
import { desktop } from "@/lib/desktop/desktop";
import { useStoredValue } from "@/lib/storage/use-stored-value";

const MAX_ROWS = 3;

export function SyncCard({
  connection,
  rows,
}: {
  readonly connection: WorkspaceConnection;
  readonly rows: readonly SidebarRow[];
}) {
  const { members } = useChatDirectory();
  const { setHistory } = useWorkspaceActions();
  const { workspace } = connection;
  const { value: chosen, store: choose } = useStoredValue(
    `avazal:history-chosen:${workspace.id}`,
    null
  );
  const label = PROVIDER_LABEL[workspace.provider];
  const percent = syncPercent(connection, rows);
  const channels = rows
    .filter((row) => !isDirect(row.conversation))
    .slice(0, MAX_ROWS);
  return (
    <EmptyState data-design="sync-card" variant="connect">
      <EmptyState.Icon>
        <ChatArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>{`Syncing ${workspace.name}`}</EmptyState.Title>
        <EmptyState.Description>
          {desktop === null
            ? `${label} limits how fast apps can read history, so recent messages load first. Older history fills in over the next few hours.`
            : "Recent messages from every channel load first. Older history keeps importing in the background — scroll up in any channel to load it sooner."}
        </EmptyState.Description>
      </EmptyState.Content>
      <div className="flex w-full flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <SyncBar percent={percent} />
          <span className="shrink-0 text-ink-faint text-xs tabular-nums leading-4">
            {percent}%
          </span>
        </div>
        <List
          aria-label={`Syncing ${workspace.name}`}
          className="divide-border-subtle border-0 ring-1 ring-border ring-inset"
          density="card"
        >
          {channels.map((row) => {
            const ready = row.conversation.latestMessageAt !== null;
            return (
              <List.Row className="h-8.5 py-0" key={row.conversation.id}>
                <List.Lane className="w-3 text-ink-faint text-label leading-5">
                  #
                </List.Lane>
                <List.Text
                  className={cn("leading-5", ready ? "text-ink" : undefined)}
                >
                  {conversationTitle(row.conversation, members)}
                </List.Text>
                <List.Meta className={ready ? "text-ink-faint" : undefined}>
                  {ready ? "Ready" : "Waiting"}
                </List.Meta>
                <List.Lane className="w-3 justify-center text-success">
                  {ready ? <SmallCheckIcon className="size-3" /> : null}
                </List.Lane>
              </List.Row>
            );
          })}
          <List.Row className="h-8.5 py-0">
            <List.Text className="text-ink leading-5">
              You can start using Avazal now.
            </List.Text>
          </List.Row>
        </List>
        {chosen === null ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-ink-muted text-xs leading-4">
              Message history to import
            </span>
            <Tabs
              aria-label="Message history to import"
              className="w-full [&>*]:flex-1 [&>*]:whitespace-nowrap"
              size="md"
              variant="segmented"
            >
              {HISTORY_OPTIONS.map((option) => (
                <Tabs.Tab
                  active={option.days === workspace.historyDays}
                  key={option.label}
                  onClick={() => {
                    setHistory({
                      workspaceId: workspace.id,
                      historyDays: option.days,
                    });
                    choose("1");
                  }}
                >
                  {option.label}
                </Tabs.Tab>
              ))}
            </Tabs>
          </div>
        ) : (
          <p className="text-ink-faint text-xs leading-4">
            Importing {historySpan(workspace.historyDays)}. Change it anytime
            from the workspace menu under Message history.
          </p>
        )}
        {workspace.plan === "free" ? (
          <p className="text-ink-faint text-xs leading-4">
            {workspace.name} is on {label}'s free plan, so Avazal keeps the last
            90 days of messages and files, the same as {label}.
          </p>
        ) : null}
      </div>
    </EmptyState>
  );
}
