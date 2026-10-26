import type { Workspace } from "@avazal/schema/chat";
import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { patchChatSearch, workspaceSearch } from "@/chat/chat-view";
import { connectChat } from "@/chat/connect-chat";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { useWorkspaceActions } from "@/chat/use-workspace-actions";
import { type WorkspaceState, workspaceState } from "@/chat/workspace-state";
import { PeopleIcon } from "@/components/chat/channels/channel-icons";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HashIcon, LeaveIcon } from "@/components/chat/chat-icons";
import {
  FLOATING_MENU,
  MENU_ICON,
  MENU_ITEM,
  MENU_NOTE,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";
import { CheckIcon, ChevronIcon, PlusIcon } from "@/components/mail/nav-icons";

const STATE_NOTE: Readonly<Record<WorkspaceState, string | null>> = {
  connecting: "Connecting",
  syncing: "Syncing",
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
  const [confirming, setConfirming] = useState(false);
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
          className="flex h-7 min-w-0 items-center gap-1.5 rounded-control px-2 outline-none hover:bg-chip focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-chip"
          data-design="workspace-menu-trigger"
        >
          <span className="truncate font-semibold text-ink text-label leading-4">
            {workspace.name}
          </span>
          <ChevronIcon className="size-3 shrink-0 text-ink-faint" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className={cn("w-70", FLOATING_MENU)}
        >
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
          <DropdownMenuSeparator className={MENU_SEPARATOR} />
          <DropdownMenuItem
            className={MENU_ITEM}
            onClick={() => openChannelDialog({ kind: "browse" })}
          >
            <HashIcon className={MENU_ICON} />
            Browse channels
          </DropdownMenuItem>
          <DropdownMenuItem
            className={MENU_ITEM}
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
          {others.length === 0 ? null : (
            <>
              <DropdownMenuSeparator className={MENU_SEPARATOR} />
              <DropdownMenuGroup>
                <p className={cn(MENU_NOTE, "h-6 font-medium")}>
                  Switch workspace
                </p>
                {connections.map((candidate) => {
                  const current = candidate.workspace.id === workspace.id;
                  const note = STATE_NOTE[workspaceState(candidate)];
                  return (
                    <DropdownMenuItem
                      className={MENU_ITEM}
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
          <DropdownMenuSeparator className={MENU_SEPARATOR} />
          {connectable.map((provider) => (
            <DropdownMenuItem
              className={MENU_ITEM}
              key={provider}
              onClick={() => connectChat(provider).catch(() => undefined)}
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
