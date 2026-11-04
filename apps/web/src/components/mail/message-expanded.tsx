import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { MessageAvatar } from "@/components/mail/message-avatar";
import { MessageContent } from "@/components/mail/message-content";
import { MessageStamp } from "@/components/mail/message-stamp";
import { OriginalToggle } from "@/components/mail/original-toggle";
import { type Owner, recipientsLine, senderLabel } from "@/mail/people";
import { useEmailDocument } from "@/mail/use-email-document";

const COLLAPSED_WHILE_MEASURING =
  "has-[[data-measuring=collapse]]:invisible has-[[data-measuring=collapse]]:absolute has-[[data-measuring=collapse]]:inset-x-0 has-[[data-measuring=collapse]]:top-7.5";

export function MessageExpanded({
  message,
  newest,
  now,
  owner,
  onCollapse,
  railed = false,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly newest: boolean;
  readonly now: Date;
  readonly owner: Owner;
  readonly sending: boolean;
  readonly onCollapse?: () => void;
  readonly railed?: boolean;
}) {
  const body = useEmailDocument(message.html);
  return (
    <section
      className="relative flex flex-col gap-2.5 pt-1 has-[[data-measuring=collapse]]:gap-0"
      data-design="message"
      data-message={message.id}
      data-newest={newest || undefined}
    >
      {railed ? (
        <span
          aria-hidden
          className="absolute top-6 bottom-0 left-2 w-px -translate-x-1/2 bg-rail"
        />
      ) : null}
      <header
        className="flex h-4 shrink-0 items-center gap-2.5"
        title={recipientsLine(message, owner)}
      >
        <MessageAvatar message={message} />
        <button
          className="min-w-0 flex-1 truncate text-left font-medium text-ink text-label leading-4 disabled:cursor-default"
          dir="auto"
          disabled={!onCollapse}
          onClick={onCollapse}
          type="button"
        >
          {senderLabel(message)}
        </button>
        <OriginalToggle body={body} />
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <MessageContent
        body={body}
        className={COLLAPSED_WHILE_MEASURING}
        message={message}
        reserve={newest ? "estimate" : "collapse"}
        sending={sending}
      />
    </section>
  );
}
