import { HeaderBar } from "@avazal/ui/components/header-bar";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { MailLink } from "@/components/mail/mail-link";

const CLOSE_READER = { thread: undefined } as const;

export function ReaderHeader() {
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
      </div>
    </HeaderBar>
  );
}
