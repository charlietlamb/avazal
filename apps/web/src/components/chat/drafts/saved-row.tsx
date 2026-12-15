import type { ConversationId } from "@avazal/schema/chat/ids";
import { List } from "@avazal/ui/components/list/list";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationLane } from "@/components/chat/conversation/conversation-lane";

export function SavedRow({
  actions,
  conversationId,
  link,
  text,
  time,
  timeIcon,
}: {
  readonly actions: ReactNode;
  readonly conversationId: ConversationId;
  readonly link?: { readonly label: string; readonly to: ChatView };
  readonly text: string;
  readonly time: string;
  readonly timeIcon?: ReactNode;
}) {
  return (
    <List.Row className="gap-3">
      {link ? (
        <List.RowLink
          aria-label={link.label}
          render={<ChatLink to={link.to} />}
        />
      ) : null}
      <ConversationLane conversationId={conversationId} />
      <List.Text>{text}</List.Text>
      <List.Lane
        className={cn(
          "w-35 text-xs tabular-nums leading-4 [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:text-ink-faint",
          timeIcon === undefined ? "text-ink-subtle" : "text-ink-muted"
        )}
      >
        {timeIcon}
        <span className="truncate">{time}</span>
      </List.Lane>
      <List.Actions className="w-37.5">
        {link ? (
          <ChatLink
            className={buttonVariants({ size: "compact-sm", variant: "tab" })}
            to={link.to}
          >
            Open
          </ChatLink>
        ) : null}
        {actions}
      </List.Actions>
    </List.Row>
  );
}
