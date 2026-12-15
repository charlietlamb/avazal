import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function MailMessageHeading({
  children,
  context,
  sender,
  senderClassName,
}: {
  readonly children: ReactNode;
  readonly context?: string | null;
  readonly sender: ReactNode;
  readonly senderClassName?: string;
}) {
  return (
    <header className="flex h-5 shrink-0 items-baseline gap-1.5">
      <span
        className={cn(
          "font-semibold text-ink text-message tracking-title",
          senderClassName
        )}
      >
        {sender}
      </span>
      {context == null ? null : (
        <span
          className="min-w-0 truncate text-ink-faint text-xs leading-4"
          dir="auto"
        >
          {context}
        </span>
      )}
      {children}
    </header>
  );
}
