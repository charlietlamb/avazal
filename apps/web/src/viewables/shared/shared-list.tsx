import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_TASK_VIEW,
  type TaskSource,
  type TaskView,
  taskDone,
} from "@avazal/schema/tasks/tasks";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DirectoryBackendContext } from "@/chat/directory/directory-backend";
import {
  API_SURFACES_BACKEND,
  SurfacesBackendContext,
} from "@/chat/surfaces/surfaces-backend";
import { ChatDirectoryContext } from "@/components/chat/shell/chat-context";
import type { ListObject } from "@/components/shared/shared-api";
import {
  sharedConversation,
  sharedDirectory,
  sharedDirectoryBackend,
} from "@/components/shared/shared-directory";
import { ListDocument } from "@/viewables/list-document";

const PUBLIC_WORKSPACE = ChatWorkspaceId.make("chws_public");

const listMeta = (source: TaskSource, author: string | null) => {
  const done = source.tasks.filter((task) =>
    taskDone(source.fields, task)
  ).length;
  const count = source.tasks.length;
  return [
    author === null ? null : `Shared by ${author}`,
    count === 1 ? "1 item" : `${count} items`,
    `${done} done`,
  ]
    .filter((part) => part !== null)
    .join(" · ");
};

/* Paper P1 · A: the whole list read-only, served from the public link with nothing fetched as a member. */
export function SharedList({
  author,
  source,
  workspace,
}: {
  readonly author: string | null;
  readonly source: TaskSource;
  readonly workspace: string;
}) {
  const queryClient = useQueryClient();
  const [scope] = useState(() => {
    const object: ListObject = {
      _tag: "List",
      viewer: { _tag: "Link" },
      conversationId: source.ref.conversationId,
      conversationName: "",
      conversationKind: "channel",
      workspaceId: PUBLIC_WORKSPACE,
      workspaceName: workspace,
      fileId: source.ref.fileId,
      title: source.title,
    };
    const surfaces = {
      ...API_SURFACES_BACKEND,
      fetchTasks: () => Promise.resolve(source),
      fetchTaskView: () => Promise.resolve(DEFAULT_TASK_VIEW),
      saveTaskView: (
        _conversationId: unknown,
        _fileId: unknown,
        _viewId: unknown,
        view: TaskView
      ) => Promise.resolve(view),
    };
    return {
      conversation: sharedConversation(object),
      directory: sharedDirectory(object, new Date()),
      directoryBackend: sharedDirectoryBackend(queryClient, surfaces, object),
      surfaces,
    };
  });
  return (
    <ChatDirectoryContext value={scope.directory}>
      <DirectoryBackendContext value={scope.directoryBackend}>
        <SurfacesBackendContext value={scope.surfaces}>
          <ListDocument
            conversation={scope.conversation}
            fileId={source.ref.fileId}
            meta={listMeta(source, author)}
            title={source.title}
          />
        </SurfacesBackendContext>
      </DirectoryBackendContext>
    </ChatDirectoryContext>
  );
}
