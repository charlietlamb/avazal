import type { ConversationId } from "@avazal/schema/chat/ids";
import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import { useWorkspaceChannels } from "@/chat/channels/use-workspace-channels";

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
  const { channels, loading } = useWorkspaceChannels();
  if (channels.length === 0) {
    return (
      <p className="px-3 pb-2.5 text-ink-muted text-xs">
        {loading ? "Loading channels…" : "Connect Slack to pick channels."}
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
