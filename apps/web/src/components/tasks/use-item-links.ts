import type { Task } from "@avazal/schema/tasks/tasks";
import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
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
  const { conversation, source } = useTasks();
  const { workspaceId } = useChatDirectory();
  const search: { readonly workspace?: string } = useSearch({ strict: false });
  const workspace = useQuery({
    ...workspacesQuery,
    select: (connections) =>
      connections.find((entry) => entry.workspace.id === workspaceId)
        ?.workspace,
  }).data;
  const fileId = source.ref.fileId;
  return {
    copyAvazal: (task: Task) =>
      copied(
        avazalItemLink(window.location.origin, search.workspace, {
          conversationId: conversation.id,
          fileId,
          itemId: task.id,
        }),
        "Avazal link copied"
      ),
    copySlack: (task: Task) => {
      const team = workspace?.externalId ?? teamOf(source.link?.webUrl);
      return team === undefined
        ? showTodoToast({ id: "todo:copied", title: "Couldn't copy the link" })
        : copied(
            slackItemLink(workspace?.domain ?? null, team, fileId, task.id),
            "Slack link copied"
          );
    },
  };
}
