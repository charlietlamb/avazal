import { ArrowUpRightIcon, ChatSlashIcon } from "@phosphor-icons/react";
import { LockIcon } from "@/components/chat/chat-icons";
import type { MessageRefSize } from "@/components/chat/message-ref/message-ref-context";
import { messageRefSurface } from "@/components/chat/message-ref/message-ref-styles";

const COPY = {
  deleted: {
    title: "Message unavailable",
    text: "It was deleted, or it hasn't synced to Avazal.",
  },
  private: {
    title: "Message in a private conversation",
    text: "You're not a member, so Avazal can't show it.",
  },
} as const;

export function MessageRefNotice({
  href,
  reason,
  size,
}: {
  readonly href?: string;
  readonly reason: keyof typeof COPY;
  readonly size: MessageRefSize;
}) {
  const copy = COPY[reason];
  return (
    <div
      className={messageRefSurface(size, "flex-row items-center gap-2.5 py-3")}
      data-ref-state={reason}
    >
      <span className="shrink-0 text-icon [&_svg]:size-4">
        {reason === "private" ? <LockIcon /> : <ChatSlashIcon />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink-secondary text-label leading-5">
          {copy.title}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {copy.text}
        </span>
      </span>
      {href === undefined ? null : (
        <a
          className="flex shrink-0 items-center gap-1 rounded-tile font-medium text-ink-muted text-xs leading-4 outline-none transition-colors hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          href={href}
          rel="noreferrer"
          target="_blank"
        >
          Open in Slack
          <ArrowUpRightIcon aria-hidden className="size-3" weight="bold" />
        </a>
      )}
    </div>
  );
}
