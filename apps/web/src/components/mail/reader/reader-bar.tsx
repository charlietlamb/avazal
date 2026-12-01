import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ConversationBarRoot } from "@/components/chat/conversation-bar/conversation-bar-root";
import { ConversationName } from "@/components/chat/conversation-bar/conversation-name";
import type { HeaderSource } from "@/components/chat/conversation-bar/conversation-source";
import { ReaderBackButton } from "@/components/mail/reader/reader-back-button";
import { displaySubject } from "@/mail/threads/thread-row-text";
import { usePaneId } from "@/panes/pane-context";

const NO_SOURCE: HeaderSource = { name: null, to: "workspace" };

export function ReaderBar({
  children,
  subject,
}: {
  readonly children?: ReactNode;
  readonly subject?: string;
}) {
  const inPane = usePaneId() !== null;
  return (
    <div
      className={cn(
        "shrink-0",
        !inPane && "border-border-subtle border-b-thin"
      )}
      data-design="reader-bar"
    >
      <ConversationBarRoot source={NO_SOURCE}>
        <ReaderBackButton />
        {subject === undefined ? null : (
          <ConversationName data-subject="" dir="auto" role="heading">
            {displaySubject(subject)}
          </ConversationName>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {children}
        </span>
      </ConversationBarRoot>
    </div>
  );
}
