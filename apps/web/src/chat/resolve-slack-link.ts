import { parseSlackLink } from "@avazal/schema/slack-link";
import type { QueryClient } from "@tanstack/react-query";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import { validateChatSearch } from "@/chat/chat-view";

export const resolveSlackLink = async (client: QueryClient, url: string) => {
  const link = parseSlackLink(url);
  if (link === null) {
    return null;
  }
  const connections = await client.ensureQueryData(workspacesQuery);
  const connection = connections.find(
    ({ workspace }) =>
      workspace.provider === "slack" &&
      (link.team
        ? workspace.externalId === link.team
        : workspace.domain === link.domain)
  );
  if (!connection) {
    return null;
  }
  const workspace = connection.workspace.id;
  const page = await client.ensureQueryData(sidebarQuery(workspace));
  const row = page.rows.find(
    ({ conversation }) => conversation.externalId === link.channel
  );
  return row
    ? validateChatSearch({
        workspace,
        conversation: row.conversation.id,
        thread: link.thread,
        message: link.message,
      })
    : null;
};
