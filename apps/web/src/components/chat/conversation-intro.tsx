import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import {
  conversationTitle,
  firstName,
  memberName,
  memberSpeaker,
} from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

const TITLE = "font-semibold text-ink text-title";
const COPY = "max-w-180 text-ink-muted text-label";

const namesOf = (names: readonly string[]) =>
  names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export function ConversationIntro({
  conversation,
  memberIds,
}: {
  readonly conversation: Conversation;
  readonly memberIds: readonly ExternalId[];
}) {
  const { me, members } = useChatDirectory();
  const personId = conversation.dmMemberId ?? me;
  if (conversation.kind === "group") {
    const others = memberIds.filter((id) => id !== me);
    return (
      <section className="flex flex-col gap-0.5 px-6 pb-4">
        <h2 className={TITLE}>{conversationTitle(conversation, members)}</h2>
        <p className={COPY}>
          This is the very beginning of your direct message history with{" "}
          {namesOf(others.map((id) => memberName(members, id)))}.
        </p>
      </section>
    );
  }
  if (
    (conversation.kind !== "dm" && conversation.kind !== "self") ||
    personId === null
  ) {
    return null;
  }
  const member = members.get(personId);
  return (
    <section className="flex flex-col gap-2 px-6 pb-4">
      <ChatAvatar size="lg" speaker={memberSpeaker(members, personId)} />
      <div className="flex flex-col gap-0.5">
        <h2 className={TITLE}>
          {conversation.kind === "self"
            ? "This is your space"
            : memberName(members, personId)}
        </h2>
        <p className={COPY}>
          {conversation.kind === "self"
            ? "Draft messages, keep links or list your to-dos here. Only you can see what you post, and it never sends a notification."
            : [
                member?.title,
                `This conversation is just between you and ${firstName(members, personId)}.`,
              ]
                .filter(Boolean)
                .join(" · ")}
        </p>
      </div>
    </section>
  );
}
