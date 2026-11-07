import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MessageAvatar } from "@/components/mail/message-avatar";
import { MessageStamp } from "@/components/mail/message-stamp";
import { OriginalToggle } from "@/components/mail/original-toggle";
import { type Owner, recipientsLine } from "@/mail/people";
import type { EmailDocumentState } from "@/mail/use-email-document";

export function MessageHeader({
  body,
  children,
  className,
  message,
  now,
  owner,
  sending,
}: {
  readonly body: EmailDocumentState;
  readonly children: ReactNode;
  readonly className?: string;
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly owner: Owner;
  readonly sending: boolean;
}) {
  return (
    <header
      className={cn("flex h-4 items-center gap-2.5", className)}
      title={recipientsLine(message, owner)}
    >
      <MessageAvatar message={message} />
      {children}
      <OriginalToggle body={body} />
      <MessageStamp message={message} now={now} sending={sending} />
    </header>
  );
}
