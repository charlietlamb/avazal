import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { WorkspaceTitle } from "@/components/chat/workspace/workspace-title";
import { SearchIcon } from "@/components/icons/app-icons";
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
    <div className="titlebar flex h-9 shrink-0 items-center justify-between gap-0.5 px-2">
      <WorkspaceTitle
        connection={connection}
        connections={connections}
        linking={linking}
        waiting={waiting}
      />
      <span className="flex w-14.5 shrink-0 items-center justify-end gap-0.5 [&>button]:text-ink-faint">
        {connection === null ? null : (
          <IconButton
            aria-label="Search"
            className="text-ink-faint"
            look="mail"
            nativeButton={false}
            render={
              <ChatLink
                to={
                  view.kind === "search"
                    ? view
                    : { kind: "search", query: "", type: "all" }
                }
              />
            }
          >
            <SearchIcon />
          </IconButton>
        )}
        <SidebarToggle />
      </span>
    </div>
  );
}
