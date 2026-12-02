import { toastHostRef } from "@avazal/ui/lib/notifications/toast-host";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { membersById } from "@/chat/directory/chat-directory";
import { DirectoryBackendContext } from "@/chat/directory/directory-backend";
import { SurfacesBackendContext } from "@/chat/surfaces/surfaces-backend";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { FIXTURE_DIRECTORY_BACKEND } from "@/components/dev/chat/backends/chat-directory-backend";
import { FIXTURE_VIEWER } from "@/components/dev/chat/backends/fixture-agents";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { todoSheetBackend } from "@/components/dev/todo-sheet/todo-sheet-backend";
import {
  TODO_SHEET_CHANNELS,
  TODO_SHEET_FILE,
  TODO_SHEET_ME,
  TODO_SHEET_MEMBERS,
  TODO_SHEET_TODAY,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import { primeMessagePreview } from "@/components/dev/todo-sheet/todo-sheet-messages";
import {
  type TodoSheetBoard,
  todoSheetScene,
} from "@/components/dev/todo-sheet/todo-sheet-scenes";
import { useAgentFixtureHooks } from "@/components/dev/todo-sheet/use-agent-fixture-hooks";
import { TasksTab } from "@/components/tasks/tasks-tab";
import { agentDirectoryQuery } from "@/tasks/agents/agent-directory";
import { ViewerContext } from "@/tasks/agents/use-viewer";
import { rememberTodoPlace } from "@/tasks/todo-places";
import { setTodoLayout } from "@/tasks/views/todo-layout";

const [TEAM] = TODO_SHEET_CHANNELS;

/* Paper boards are 1176 × 620 with a 34px channel tab strip; the frame is the area under it. */
const SHEET_HEIGHT = 586;

const DIRECTORY: ChatDirectory = {
  capabilities: {
    presence: "avazal-only",
    typing: "avazal-only",
    readState: "avazal-only",
    threadReadState: "none",
    threads: "all-conversations",
    customEmoji: false,
    scheduleSend: false,
    pins: true,
    bookmarks: true,
    canvases: true,
    lists: true,
    huddles: false,
    linkOut: { label: "Slack" },
  },
  connectable: [],
  conversations: new Map(
    TODO_SHEET_CHANNELS.map((channel) => [channel.externalId, channel] as const)
  ),
  emoji: new Map(),
  historyDays: 90,
  me: TODO_SHEET_ME,
  members: membersById(TODO_SHEET_MEMBERS),
  now: TODO_SHEET_TODAY,
  orgs: [],
  ownAppId: null,
  plan: "paid",
  provider: "slack",
  sendingPaused: false,
  withFiles: false,
  workspaceId: FIXTURE_WORKSPACE_ID,
  workspaceName: "Autumn",
};

const DIRECTORY_BACKEND = {
  ...FIXTURE_DIRECTORY_BACKEND,
  fetchConversationMembers: () =>
    Promise.resolve({ members: TODO_SHEET_MEMBERS }),
};

export function TodoSheetPreview({
  board,
}: {
  readonly board: TodoSheetBoard;
}) {
  const scene = todoSheetScene(board);
  const queryClient = useQueryClient();
  const [claimToasts] = useState(toastHostRef);
  const [backend] = useState(() => {
    primeMessagePreview(queryClient);
    rememberTodoPlace(TODO_SHEET_FILE, {
      itemId: null,
      scrollTop: 0,
      tabId: scene.tab,
    });
    setTodoLayout(TODO_SHEET_FILE, scene.layout);
    const sheet = todoSheetBackend(scene, board === "merge-rule");
    queryClient
      .prefetchQuery(agentDirectoryQuery(sheet))
      .catch(() => undefined);
    return sheet;
  });
  useAgentFixtureHooks(backend);
  if (TEAM === undefined) {
    return null;
  }
  return (
    <ChatDirectoryContext value={DIRECTORY}>
      <DirectoryBackendContext value={DIRECTORY_BACKEND}>
        <SurfacesBackendContext value={backend}>
          <ViewerContext value={FIXTURE_VIEWER}>
            <main
              className="relative flex overflow-clip bg-panel"
              data-todo-sheet-frame=""
              ref={claimToasts}
              style={{ width: scene.width, height: SHEET_HEIGHT }}
            >
              <TasksTab conversation={TEAM} fileId={TODO_SHEET_FILE} />
            </main>
          </ViewerContext>
        </SurfacesBackendContext>
      </DirectoryBackendContext>
    </ChatDirectoryContext>
  );
}
