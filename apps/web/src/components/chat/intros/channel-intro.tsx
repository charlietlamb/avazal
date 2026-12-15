import type { Conversation } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { conversationTitle, memberName } from "@/chat/directory/chat-directory";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { IntroSection } from "@/components/chat/intros/intro-section";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const createdOn = (at: Date) =>
  at.toLocaleDateString("en-US", { month: "long", day: "numeric" });

export function ChannelIntro({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { members } = useChatDirectory();
  const creator =
    conversation.createdBy === null || conversation.createdBy === undefined
      ? null
      : memberName(members, conversation.createdBy);
  const created =
    creator === null || !conversation.createdAt
      ? null
      : `${creator} created this channel on ${createdOn(conversation.createdAt)}.`;
  return (
    <IntroSection
      actions={
        <>
          <Link
            className={buttonVariants({ size: "mail", variant: "line" })}
            search={detailsSearch("about")}
            to="."
          >
            Channel details
          </Link>
          <Button
            onClick={() => openChannelDialog({ kind: "invite", conversation })}
            size="mail"
            type="button"
            variant="line"
          >
            Add people
          </Button>
        </>
      }
      className="pt-10 pb-2"
      media={
        <span className="flex size-14 items-center justify-center rounded-palette bg-alpha-4 ring-1 ring-border ring-inset">
          <ConversationIcon
            className="size-6.5 text-ink-secondary"
            conversation={conversation}
          />
        </span>
      }
      title={`This is the very beginning of #${conversationTitle(conversation, members)}`}
    >
      {[created, conversation.purpose].filter(Boolean).join(" ")}
    </IntroSection>
  );
}
