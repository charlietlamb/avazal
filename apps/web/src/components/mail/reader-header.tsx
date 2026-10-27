import { HeaderBar } from "@avazal/ui/components/header-bar";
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
    <HeaderBar className="justify-between gap-3 px-3" size="lg">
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
      <HeaderBar.Actions className="shrink-0 gap-1.5">
        {actions}
      </HeaderBar.Actions>
    </HeaderBar>
  );
}
