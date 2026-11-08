import { ExternalId } from "@avazal/schema/chat/ids";
import type { AppSelect } from "@/chat/app-content/app-content";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { VALUE } from "@/components/chat/controls/select-styles";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
