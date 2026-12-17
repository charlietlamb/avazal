import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Divider } from "@avazal/ui/components/divider/divider";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { COMPOSER_CARD } from "@avazal/ui/lib/styles/composer-card-styles";
import {
  AtIcon,
  BellIcon,
  DotsThreeIcon,
  HeadphonesIcon,
  PlusIcon,
  SmileyIcon,
  TextAaIcon,
} from "@phosphor-icons/react";
import { HashIcon } from "@/components/chat/chat-icons";
import { ComposerBody } from "@/components/chat/composer/frame/composer-body";
import { ComposerFooter } from "@/components/chat/composer/frame/composer-footer";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";
import { ComposerToolbar } from "@/components/chat/composer/toolbar/composer-toolbar";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { ConversationName } from "@/components/chat/conversation-bar/conversation-name";
import { ConversationTitle } from "@/components/chat/conversation-bar/conversation-title";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MessageHeader } from "@/components/chat/message/layout/message-header";
import { RichTextView } from "@/components/chat/rich-text";
import { CloseIcon } from "@/components/icons/app-icons";
import {
  type DemoPerson,
  dan,
  ines,
  sarah,
} from "@/components/landing/demo/demo-people";

const ROOT =
  "Custom domains are on staging. Can we check redirects and TLS before we ship?";
const UPDATE =
  "The redirect fix is ready for review. TLS checks look good on staging.";
const REPLY =
  "Confirmed: the new certificate is valid and the redirect keeps the custom hostname.";

const speaker = ({ id, name, image }: DemoPerson) => ({
  id,
  name,
  imageUrl: image,
  emoji: null,
  isApp: false,
});

function ChatComposer({
  channel,
  thread,
}: {
  readonly channel: string;
  readonly thread: boolean;
}) {
  return (
    <div className="mx-3 mb-3">
      <div className={COMPOSER_CARD}>
        <ComposerBody>
          <p className="px-1 text-ink-subtle text-message">
            {thread ? "Reply…" : `Message #${channel}`}
          </p>
          <ComposerFooter>
            <ComposerToolbar className="mr-auto">
              <ComposerTool aria-label="Add attachment" variant="attach">
                <PlusIcon />
              </ComposerTool>
              <ComposerTool aria-label="Formatting">
                <TextAaIcon />
              </ComposerTool>
              <ComposerTool aria-label="Emoji">
                <SmileyIcon />
              </ComposerTool>
              <ComposerTool aria-label="Mention someone">
                <AtIcon />
              </ComposerTool>
            </ComposerToolbar>
            <SendButton
              keys="mod+enter"
              label="Send"
              onSubmit={() => undefined}
              ready={false}
            />
          </ComposerFooter>
        </ComposerBody>
      </div>
    </div>
  );
}

function ChannelHeader({
  channel,
  thread,
}: {
  readonly channel: string;
  readonly thread: boolean;
}) {
  if (thread) {
    return (
      <HeaderBar className="border-border-subtle" size="pane">
        <HeaderBar.Title>Thread</HeaderBar.Title>
        <span className="mr-auto truncate text-ink-muted text-xs">
          in #{channel}
        </span>
        <IconButton aria-label="Close thread" look="header">
          <CloseIcon />
        </IconButton>
      </HeaderBar>
    );
  }
  return (
    <HeaderBar
      className="@container/conversation-bar border-border-subtle"
      size="lg"
    >
      <ConversationTitle>
        <HashIcon />
        <ConversationName>{channel}</ConversationName>
      </ConversationTitle>
      <IconButton aria-label="Start huddle" look="header">
        <HeadphonesIcon />
      </IconButton>
      <IconButton aria-label="Notifications" look="header">
        <BellIcon />
      </IconButton>
      <IconButton aria-label="Channel actions" look="header">
        <DotsThreeIcon weight="bold" />
      </IconButton>
    </HeaderBar>
  );
}

function ChatLine({
  person,
  text,
  time,
  replies = false,
}: {
  readonly person: DemoPerson;
  readonly text: string;
  readonly time: string;
  readonly replies?: boolean;
}) {
  return (
    <div className="flex min-w-0 gap-2 px-3 py-2">
      <ChatAvatar className="mt-px" size="message" speaker={speaker(person)} />
      <div className="min-w-0 flex-1">
        <MessageHeader>
          <span className="truncate font-semibold text-ink text-message">
            {person.name}
          </span>
          <span className="shrink-0 text-ink-faint text-xs">{time}</span>
        </MessageHeader>
        <RichTextView content={plainRichText(text)} />
        {replies ? (
          <div className="mt-1 flex items-center gap-2 text-ink-muted text-xs">
            <Avatar.Stack>
              <ChatAvatar size="sm" speaker={speaker(dan)} />
            </Avatar.Stack>
            <span className="font-semibold text-ink-menu text-label">
              1 reply
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function WorkspaceDemoChannel({
  channel,
  thread = false,
}: {
  readonly channel: "engineering" | "launch";
  readonly thread?: boolean;
}) {
  return (
    <>
      <ChannelHeader channel={channel} thread={thread} />
      <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden pb-2">
        {thread ? null : (
          <Divider variant="strong">
            <Divider.Rule />
            <Divider.Label>Monday, January 12</Divider.Label>
            <Divider.Rule />
          </Divider>
        )}
        {channel === "launch" ? (
          <>
            <ChatLine
              person={ines}
              replies={!thread}
              text={ROOT}
              time="10:41 AM"
            />
            {thread ? (
              <ChatLine person={dan} text={REPLY} time="10:46 AM" />
            ) : (
              <ChatLine person={sarah} text={UPDATE} time="10:47 AM" />
            )}
          </>
        ) : (
          <ChatLine
            person={sarah}
            text="Let’s keep final rollout updates in #launch."
            time="10:40 AM"
          />
        )}
      </div>
      <ChatComposer channel={channel} thread={thread} />
    </>
  );
}
