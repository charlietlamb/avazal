import { slackConversationUrl } from "@avazal/schema/refs/parsers/slack";
import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { PickerMenu } from "@/components/tasks/menus/picker-menu";
import { linkedMessage } from "@/tasks/links/linked-message";

const CHANNEL_KINDS: ReadonlySet<string> = new Set(["channel", "private"]);

export function ChannelEditor({
  cell,
  design,
  lane,
  opened,
  save,
  value,
  view,
}: EditorProps) {
  const { conversations } = useChatDirectory();
  const channels = [...conversations.values()].filter((conversation) =>
    CHANNEL_KINDS.has(conversation.kind)
  );
  const selected =
    value._tag === "Refs"
      ? value.refs.flatMap(
          (ref) =>
            linkedMessage(ref, conversations).conversation?.externalId ?? []
        )
      : [];
  return (
    <PickerMenu
      cell={cell}
      defaultOpen={opened}
      design={design}
      lane={lane}
      multi={false}
      onChange={(ids) =>
        save(
          ids.length === 0
            ? EMPTY_VALUE
            : {
                _tag: "Refs",
                refs: ids.map((id) => ({
                  kind: "channel",
                  url: slackConversationUrl("app", id, null),
                  label: null,
                })),
              }
        )
      }
      options={channels.map((channel) => ({
        id: channel.externalId,
        label: (
          <span className="flex min-w-0 items-center gap-1.5">
            <ChannelGlyph conversation={channel} />
            <span className="truncate">{channel.name}</span>
          </span>
        ),
        text: channel.name ?? "",
      }))}
      search="Find a channel"
      selected={selected}
    >
      {view}
    </PickerMenu>
  );
}
