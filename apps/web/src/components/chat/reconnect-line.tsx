import { useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/chat-queries";
import type { OutboxEntry } from "@/chat/composer/outbox";
import { notSentLine } from "@/chat/composer/send-failure";
import { AlertIcon } from "@/components/chat/composer/composer-icons";
import {
  OUTBOX_LINE,
  OUTBOX_PRIMARY_ACTION,
  OUTBOX_SECONDARY_ACTION,
} from "@/components/chat/outbox-actions";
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
  return (
    <p className={OUTBOX_LINE} role="alert">
      <AlertIcon className="shrink-0 text-destructive" strokeWidth="1.4" />
      <span className="text-destructive">{notSentLine(reason)}</span>
      {provider === null ? null : (
        <button
          className={OUTBOX_PRIMARY_ACTION}
          onClick={() => startChatConnect(provider)}
          type="button"
        >
          Reconnect
        </button>
      )}
      <button
        className={OUTBOX_SECONDARY_ACTION}
        onClick={onDiscard}
        type="button"
      >
        Delete
      </button>
    </p>
  );
}
