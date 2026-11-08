import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { MailLink } from "@/components/mail/shell/mail-link";

const CLOSE_READER = { thread: undefined } as const;

export function ReaderHeader() {
  return (
    <HeaderBar className="justify-between gap-3 px-3" size="lg">
      <div className="flex min-w-0 items-center gap-0.5">
        <MailLink
          aria-keyshortcuts="Escape"
          aria-label="Back to list"
          className={ICON_BUTTON_LOOKS.mail}
          go={CLOSE_READER}
        >
          <ArrowLeftIcon />
        </MailLink>
      </div>
    </HeaderBar>
  );
}
