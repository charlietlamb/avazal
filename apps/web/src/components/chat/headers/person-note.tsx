import type { ExternalId } from "@avazal/schema/chat/ids";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { Dot } from "@avazal/ui/components/dot";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { presenceNotes } from "@/chat/realtime/realtime-model";
import { useLivePresence } from "@/chat/realtime/use-realtime";
import { ConversationBar } from "@/components/chat/conversation-bar/conversation-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function PersonNote({ memberId }: { readonly memberId: ExternalId }) {
  const { members, now } = useChatDirectory();
  const presence = useLivePresence(memberId);
  const member = members.get(memberId);
  const status = member?.status
    ? [
        member.status.emoji ? shortcodeText(member.status.emoji) : null,
        member.status.text,
      ]
        .filter(Boolean)
        .join(" ")
    : null;
  const parts = [
    status,
    ...presenceNotes(presence, now),
    member?.timeZone ? `${clock12(now, member.timeZone)} local` : null,
  ].filter((part): part is string => Boolean(part));
  return (
    <ConversationBar.Topic>
      {parts.map((part, index) => (
        <span key={part}>
          {index === 0 ? null : (
            <Dot className="mx-1.5 inline-block align-middle" />
          )}
          {part}
        </span>
      ))}
    </ConversationBar.Topic>
  );
}
