import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { READER_BAR_BUTTON } from "@/components/mail/reader/reader-bar-button";
import { MailLink } from "@/components/mail/shell/mail-link";
import type { MailTarget } from "@/mail/state/mail-navigation";
import { useMailRoute } from "@/mail/state/mail-route";
import { returnToList } from "@/mail/state/use-mail-tabs";
import { usePaneId } from "@/panes/pane-context";

const BACK: MailTarget = { thread: undefined };

export function ReaderBackButton() {
  const { threadId, view } = useMailRoute();
  const pane = usePaneId();
  return (
    <MailLink
      aria-keyshortcuts="Escape"
      aria-label="Back to list"
      className={cn(READER_BAR_BUTTON, pane === null && "-ml-1.5")}
      go={BACK}
      onClick={() => {
        if (threadId !== null && pane === null) {
          returnToList(threadId, view);
        }
      }}
    >
      <CaretLeftIcon />
    </MailLink>
  );
}
