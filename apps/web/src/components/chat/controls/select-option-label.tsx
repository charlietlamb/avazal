import { ExternalId } from "@avazal/schema/chat/ids";
import type { AppSelect } from "@/chat/app-content/app-content";
import { memberSpeaker } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { VALUE } from "@/components/chat/controls/select-styles";

export function OptionLabel({
  label,
  select,
  value,
}: {
  readonly label: string;
  readonly select: AppSelect;
  readonly value: string;
}) {
  const { members } = useChatDirectory();
  if (select.source === "users") {
    return (
      <>
        <ChatAvatar
          size="xs"
          speaker={memberSpeaker(members, ExternalId.make(value))}
        />
        <span className={VALUE}>{label}</span>
      </>
    );
  }
  if (select.source === "conversations" || select.source === "channels") {
    return (
      <>
        <span className="text-ink-subtle">#</span>
        <span className={VALUE}>{label}</span>
      </>
    );
  }
  return <span className={VALUE}>{label}</span>;
}
