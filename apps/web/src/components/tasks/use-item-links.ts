import { todoViewableId, viewablePath } from "@avazal/schema/refs/viewable";
import type { Task } from "@avazal/schema/tasks/tasks";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearch } from "@tanstack/react-router";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { taskItemParam } from "@/chat/surfaces/task-item";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasksLatest } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { openInNewTab } from "@/panes/open-in-new-tab";
import { mainRouter } from "@/panes/pane-routers";
import { avazalItemLink, slackItemLink } from "@/tasks/links/item-links";

const URL_TEAM = /\/(?:client|docs|lists)\/(T[A-Z0-9]+)/;

const teamOf = (url: string | undefined) =>
  url === undefined ? undefined : URL_TEAM.exec(url)?.[1];

const copied = (text: string, title: string) =>
  navigator.clipboard
    .writeText(text)
    .then(() => showTodoToast({ id: "todo:copied", title }))
    .catch(() =>
      showTodoToast({ id: "todo:copied", title: "Couldn't copy the link" })
    );

export function useItemLinks() {
  const latest = useTasksLatest();
  const router = useRouter();
  const { me, workspaceId } = useChatDirectory();
  const search: { readonly workspace?: string } = useSearch({ strict: false });
  const workspace = useQuery({
    ...workspacesQuery,
    enabled: me !== null,
    select: (connections) =>
      connections.find((entry) => entry.workspace.id === workspaceId)
        ?.workspace,
  }).data;
  return {
    copyAvazal: (task: Task) => {
      const { conversation, source } = latest();
      return copied(
        avazalItemLink(window.location.origin, search.workspace, {
          conversationId: conversation.id,
          fileId: source.ref.fileId,
          itemId: task.id,
        }),
        "Avazal link copied"
      );
    },
    openInNewTab: (task: Task) => {
      if (workspaceId !== null) {
        openInNewTab(
          viewablePath(
            workspaceId,
            todoViewableId(latest().source.ref.fileId, task.id)
          )
        );
      }
    },
    openPage: (task: Task) => {
      const { conversation, source } = latest();
      const { fileId } = source.ref;
      (mainRouter() ?? router)
        .navigate({
          to: "/w/chat",
          search: {
            workspace: workspaceId ?? undefined,
            conversation: conversation.id,
            panel: `list:${fileId}`,
            item: taskItemParam({ fileId, itemId: task.id }),
            full: true,
          },
        })
        .catch(() => undefined);
    },
    copySlack: (task: Task) => {
      const { source } = latest();
      const team = workspace?.externalId ?? teamOf(source.link?.webUrl);
      return team === undefined
        ? showTodoToast({ id: "todo:copied", title: "Couldn't copy the link" })
        : copied(
            slackItemLink(
              workspace?.domain ?? null,
              team,
              source.ref.fileId,
              task.id
            ),
            "Slack link copied"
          );
    },
  };
}
