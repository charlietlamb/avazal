import type { ConversationId } from "@avazal/schema/chat/ids";
import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import { useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { allConversationsQuery } from "@/settings/slack-import/slack-import-queries";

const CHANNEL_KINDS = new Set(["channel", "private"]);

const toggled = (
  ids: readonly ConversationId[],
  id: ConversationId,
  checked: boolean
) => (checked ? [...ids, id] : ids.filter((existing) => existing !== id));

export function ChannelChecklist({
  onChange,
  value,
}: {
  readonly onChange: (ids: readonly ConversationId[]) => void;
  readonly value: readonly ConversationId[];
}) {
  const workspaces = useQuery(workspacesQuery);
  const workspaceId = workspaces.data?.[0]?.workspace.id ?? null;
  const sidebar = useQuery(allConversationsQuery(workspaceId));
  const channels = (sidebar.data?.rows ?? [])
    .map((row) => row.conversation)
    .filter((conversation) => CHANNEL_KINDS.has(conversation.kind));
  if (channels.length === 0) {
    return (
      <p className="px-3 pb-2.5 text-ink-muted text-xs">
        {sidebar.isPending && workspaceId !== null
          ? "Loading channels…"
          : "Connect Slack to pick channels."}
      </p>
    );
  }
  return (
    <ul className="flex max-h-44 flex-col overflow-y-auto px-3 pb-2.5">
      {channels.map((conversation) => (
        <li key={conversation.id}>
          <label
            className="flex h-8 cursor-pointer items-center gap-2.5 text-ink-secondary text-label"
            htmlFor={`reach-${conversation.id}`}
          >
            <Checkbox
              checked={value.includes(conversation.id)}
              id={`reach-${conversation.id}`}
              onCheckedChange={(checked) =>
                onChange(toggled(value, conversation.id, checked))
              }
            />
            <span className="truncate">#{conversation.name ?? "channel"}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}
