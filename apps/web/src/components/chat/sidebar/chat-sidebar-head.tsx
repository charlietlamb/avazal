import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { type ChatView, searchView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { NewMessageButton } from "@/components/chat/new-message/new-message-button";
import { NewMessageCommand } from "@/components/chat/new-message/new-message-command";
import { WorkspaceTitle } from "@/components/chat/workspace/workspace-title";
import { SearchIcon } from "@/components/icons/app-icons";
import { SidebarHead } from "@/components/shell/sidebar-head";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

export function ChatSidebarHead({
  connection,
  connections,
  linking,
  view,
  waiting,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly linking: boolean;
  readonly view: ChatView;
  readonly waiting: boolean;
}) {
  return (
    <SidebarHead>
      <span className="flex min-w-0 flex-1">
        <WorkspaceTitle
          connection={connection}
          connections={connections}
          linking={linking}
          waiting={waiting}
        />
      </span>
      {connection === null ? null : (
        <>
          <IconButton
            aria-label="Search"
            className="[&_svg]:size-4"
            look="header"
            nativeButton={false}
            render={
              <ChatLink to={view.kind === "search" ? view : searchView()} />
            }
          >
            <SearchIcon />
          </IconButton>
          <NewMessageButton />
          <NewMessageCommand />
        </>
      )}
      <SidebarToggle />
    </SidebarHead>
  );
}
