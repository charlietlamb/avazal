import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Divider } from "@avazal/ui/components/divider/divider";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import { BellIcon, DotsThreeIcon, HeadphonesIcon } from "@phosphor-icons/react";
import { HashIcon } from "@/components/chat/chat-icons";
import { ConversationName } from "@/components/chat/conversation-bar/conversation-name";
import { ConversationTitle } from "@/components/chat/conversation-bar/conversation-title";
import { CloseIcon } from "@/components/icons/app-icons";
import {
  DESIGN,
  ENGINEERING,
  REPLY,
  ROOT,
  SENT_REPLY,
  THREAD,
} from "@/components/landing/workspace-demo/workspace-demo-chat-data";
import { WorkspaceDemoComposer } from "@/components/landing/workspace-demo/workspace-demo-composer";
import { WorkspaceDemoMessage } from "@/components/landing/workspace-demo/workspace-demo-message";

const MESSAGES = { design: DESIGN, eng: ENGINEERING, thread: THREAD };

export function WorkspaceDemoChannel({
  channel,
  replied,
  latest = true,
  typing,
  running,
}: {
  readonly channel: keyof typeof MESSAGES;
  readonly replied?: boolean;
  readonly latest?: boolean;
  readonly typing?: boolean;
  readonly running?: boolean;
}) {
  const thread = channel === "thread";
  const replies = replied ? 2 : 1;
  const messages = latest ? MESSAGES[channel] : MESSAGES[channel].slice(0, -1);
  return (
    <>
      <HeaderBar
        className="@container/conversation-bar border-border-subtle"
        size={thread ? "pane" : "lg"}
      >
        {thread ? (
          <>
            <HeaderBar.Title>Thread</HeaderBar.Title>
            <span className="mr-auto truncate text-ink-muted text-xs">
              in #design
            </span>
            <IconButton aria-label="Close thread" look="header">
              <CloseIcon />
            </IconButton>
          </>
        ) : (
          <>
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
          </>
        )}
      </HeaderBar>
      <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden pb-2">
        {thread ? null : (
          <Divider variant="strong">
            <Divider.Rule />
            <Divider.Label>Monday, January 12</Divider.Label>
            <Divider.Rule />
          </Divider>
        )}
        {messages.map((message) => (
          <WorkspaceDemoMessage
            {...message}
            className={cn(
              "desktop" in message && "max-xl:hidden",
              "compact" in message && latest && "max-lg:hidden"
            )}
            key={message.time}
            replies={
              channel === "design" && message === ROOT ? replies : undefined
            }
          />
        ))}
        {thread && replied ? <WorkspaceDemoMessage {...SENT_REPLY} /> : null}
      </div>
      <WorkspaceDemoComposer
        draft={typing ? REPLY : undefined}
        label={thread ? "Reply…" : `Message #${channel}`}
        running={running === true}
      />
    </>
  );
}
