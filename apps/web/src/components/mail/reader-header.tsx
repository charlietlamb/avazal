import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";

const CLOSE_READER = { thread: undefined } as const;

export function ReaderHeader({
  start,
  actions,
}: {
  readonly start?: ReactNode;
  readonly actions?: ReactNode;
}) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-border border-b px-3">
      <div className="flex min-w-0 items-center gap-0.5">
        <MailLink
          aria-keyshortcuts="Escape"
          aria-label="Back to list"
          className={buttonVariants({ variant: "ghost", size: "mail-icon" })}
          go={CLOSE_READER}
        >
          <ArrowLeftIcon />
        </MailLink>
        {start}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
    </header>
  );
}
