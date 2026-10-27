import { useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/chat-queries";
import type { OutboxEntry } from "@/chat/composer/outbox";
import { notSentLine } from "@/chat/composer/send-failure";
import { type OutboxAction, OutboxLine } from "@/components/chat/outbox-line";
import { startChatConnect } from "@/errors/show-error-toast";

export function ReconnectLine({
  entry,
  onDiscard,
  reason,
}: {
  readonly entry: OutboxEntry;
  readonly onDiscard: () => void;
  readonly reason: string;
}) {
  const workspaces = useQuery(workspacesQuery);
  const provider =
    workspaces.data?.find(
      (connection) => connection.workspace.id === entry.workspaceId
    )?.workspace.provider ?? null;
  const reconnect: readonly OutboxAction[] =
    provider === null
      ? []
      : [
          {
            label: "Reconnect",
            onClick: () => startChatConnect(provider),
            primary: true,
          },
        ];
  return (
    <OutboxLine
      actions={[...reconnect, { label: "Delete", onClick: onDiscard }]}
      text={notSentLine(reason)}
      tone="failed"
    />
  );
}
