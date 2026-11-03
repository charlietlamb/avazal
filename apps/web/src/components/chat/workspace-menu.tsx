import type { Workspace } from "@avazal/schema/chat";
import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { MENU_ICON, MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { ClockIcon, LinkIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { patchChatSearch, workspaceSearch } from "@/chat/chat-view";
import { historyLabel } from "@/chat/history-depth";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { useWorkspaceActions } from "@/chat/use-workspace-actions";
import { type WorkspaceState, workspaceState } from "@/chat/workspace-state";
import { PeopleIcon } from "@/components/chat/channels/channel-icons";
import { SlackConnectDialog } from "@/components/chat/channels/slack-connect-dialog";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HashIcon, LeaveIcon } from "@/components/chat/chat-icons";
import { HistoryDepthItems } from "@/components/chat/history-depth-items";
import { CheckIcon, ChevronIcon, PlusIcon } from "@/components/mail/nav-icons";
import { startChatConnect } from "@/errors/show-error-toast";

const STATE_NOTE: Readonly<Record<WorkspaceState, string | null>> = {
  connecting: "Connecting",
  syncing: "Syncing",
  importing: null,
  disconnected: "Disconnected",
  live: null,
};

const PLAN_LABEL = { free: "Free plan", paid: "Paid plan" } as const;

const connectLabel = (
  provider: ChatProviderId,
  connectable: readonly ChatProviderId[]
) =>
  connectable.length === 1
    ? "Connect another workspace"
    : `Connect a ${PROVIDER_LABEL[provider]} workspace`;

function WorkspaceLogo({
  className,
  workspace,
}: {
  readonly className?: string;
  readonly workspace: Workspace;
}) {
  return workspace.iconUrl === null ? (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md bg-ink font-semibold text-background",
        className
      )}
    >
      {workspace.name.slice(0, 1).toUpperCase()}
    </span>
  ) : (
    <img
      alt=""
      className={cn("shrink-0 rounded-md object-cover", className)}
      height={28}
      src={workspace.iconUrl}
      width={28}
    />
  );
}

const subtitleOf = (workspace: Workspace) =>
  [
    workspace.domain,
    workspace.plan === null ? null : PLAN_LABEL[workspace.plan],
  ]
    .filter((part) => part !== null)
    .join(" · ");

export function WorkspaceMenu({
  connection,
  connections,
}: {
  readonly connection: WorkspaceConnection;
  readonly connections: readonly WorkspaceConnection[];
}) {
  const [connectOpen, setConnectOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { disconnect } = useWorkspaceActions();
  const { connectable } = useChatDirectory();
  const { workspace } = connection;
  const others = connections.filter(
    (candidate) => candidate.workspace.id !== workspace.id
  );
  const subtitle = subtitleOf(workspace);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "flex h-7 min-w-0 items-center gap-1.5 rounded-control px-2 outline-none hover:bg-chip",
            FOCUS_RING,
            "data-popup-open:bg-chip"
          )}
          data-design="workspace-menu-trigger"
          ref={trigger}
        >
          <span className="truncate font-semibold text-ink text-label leading-4">
            {workspace.name}
          </span>
          <ChevronIcon className="size-3 shrink-0 text-ink-faint" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-70">
          <div className="flex items-center gap-2.5 p-2">
            <WorkspaceLogo
              className="size-7 text-label"
              workspace={workspace}
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-semibold text-ink text-label leading-4">
                {workspace.name}
              </span>
              {subtitle === "" ? null : (
                <span className="truncate text-2xs text-ink-faint leading-3.5">
                  {subtitle}
                </span>
              )}
            </span>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() =>
              openChannelDialog({ kind: "browse" }, trigger.current)
            }
          >
            <HashIcon className={MENU_ICON} />
            Browse channels
          </DropdownMenuItem>
          <DropdownMenuItem
            render={
              <Link
                search={patchChatSearch({ kind: "directory", tab: "people" })}
                to="."
              />
            }
          >
            <PeopleIcon className={MENU_ICON} />
            People and user groups
          </DropdownMenuItem>
          {workspace.provider === "slack" ? (
            <DropdownMenuItem onClick={() => setConnectOpen(true)}>
              <LinkIcon className={MENU_ICON} />
              Slack Connect
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ClockIcon className={MENU_ICON} />
              <span className="flex-1">Message history</span>
              <span className="font-normal text-2xs text-ink-subtle leading-3.5">
                {historyLabel(workspace.historyDays)}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <HistoryDepthItems
                historyDays={workspace.historyDays}
                workspaceId={workspace.id}
              />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {others.length === 0 ? null : (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
                {connections.map((candidate) => {
                  const current = candidate.workspace.id === workspace.id;
                  const note = STATE_NOTE[workspaceState(candidate)];
                  return (
                    <DropdownMenuItem
                      key={candidate.workspace.id}
                      render={
                        <Link
                          search={workspaceSearch(candidate.workspace.id)}
                          to="."
                        />
                      }
                    >
                      <WorkspaceLogo
                        className="size-4 text-3xs"
                        workspace={candidate.workspace}
                      />
                      <span className="flex-1 truncate">
                        {candidate.workspace.name}
                      </span>
                      {note === null ? null : (
                        <span className="font-normal text-2xs text-ink-subtle leading-3.5">
                          {note}
                        </span>
                      )}
                      <span className="flex w-3.5 justify-center">
                        {current ? <CheckIcon className={MENU_ICON} /> : null}
                      </span>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuGroup>
            </>
          )}
          <DropdownMenuSeparator />
          {connectable.map((provider) => (
            <DropdownMenuItem
              key={provider}
              onClick={() => startChatConnect(provider)}
            >
              <PlusIcon className={MENU_ICON} />
              {connectLabel(provider, connectable)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            className={cn(
              MENU_ITEM,
              "text-destructive data-highlighted:text-destructive"
            )}
            onClick={() => setConfirming(true)}
          >
            <LeaveIcon className="size-3.5" />
            Disconnect {workspace.name}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {connectOpen ? (
        <SlackConnectDialog
          onClose={() => setConnectOpen(false)}
          workspace={workspace}
        />
      ) : null}
      <ConfirmDialog
        confirmLabel="Disconnect"
        description={`Avazal stops syncing ${workspace.name} and deletes its messages and files from Avazal. ${PROVIDER_LABEL[workspace.provider]} is untouched.`}
        destructive
        onClose={() => setConfirming(false)}
        onConfirm={() => disconnect(connection.account.id)}
        open={confirming}
        title={`Disconnect ${workspace.name}?`}
      />
    </>
  );
}
