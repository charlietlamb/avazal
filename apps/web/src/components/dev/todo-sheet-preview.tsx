import { PanelToaster } from "@avazal/ui/components/sonner";
import { useState } from "react";
import { membersById } from "@/chat/chat-directory";
import { DirectoryBackendContext } from "@/chat/directory-backend";
import { SurfacesBackendContext } from "@/chat/surfaces-backend";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/chat-context";
import { FIXTURE_DIRECTORY_BACKEND } from "@/components/dev/chat-directory-backend";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat-fixture-board";
import { todoSheetBackend } from "@/components/dev/todo-sheet-backend";
import {
  TODO_SHEET_CHANNELS,
  TODO_SHEET_FILE,
  TODO_SHEET_MEMBERS,
  TODO_SHEET_TODAY,
} from "@/components/dev/todo-sheet-fixture";
import {
  type TodoSheetBoard,
  todoSheetScene,
} from "@/components/dev/todo-sheet-scenes";
import { TasksTab } from "@/components/tasks/tasks-tab";

const [TEAM] = TODO_SHEET_CHANNELS;

/* The 1184 × 796 sheet frame from the Paper boards, under the shell's 80px channel header. */
const SHEET = { width: 1184, height: 796 } as const;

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
  me: TODO_SHEET_MEMBERS[1]?.externalId ?? null,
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
  const [backend] = useState(() => todoSheetBackend(todoSheetScene(board)));
  if (TEAM === undefined) {
    return null;
  }
  return (
    <ChatDirectoryContext value={DIRECTORY}>
      <DirectoryBackendContext value={DIRECTORY_BACKEND}>
        <SurfacesBackendContext value={backend}>
          <main
            className="relative flex overflow-clip bg-panel"
            data-todo-sheet-frame=""
            style={SHEET}
          >
            <TasksTab conversation={TEAM} fileId={TODO_SHEET_FILE} />
            <PanelToaster />
          </main>
        </SurfacesBackendContext>
      </DirectoryBackendContext>
    </ChatDirectoryContext>
  );
}
