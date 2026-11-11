import { Kbd } from "@avazal/ui/components/kbd";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { MailLink } from "@/components/mail/shell/mail-link";
import type { ReaderPosition } from "@/mail/reader/reader-position";
import type { MailTarget } from "@/mail/state/mail-navigation";
import { useMailRoute } from "@/mail/state/mail-route";
import { returnToList } from "@/mail/state/use-mail-tabs";
import { usePaneId } from "@/panes/pane-context";

const BACK: MailTarget = { thread: undefined };

export function ReaderBackRow({
  label,
  position,
}: {
  readonly label: string;
  readonly position: ReaderPosition | null;
}) {
  const { threadId, view } = useMailRoute();
  const pane = usePaneId();
  return (
    <div
      className="mb-3.5 -ml-2 flex h-7 shrink-0 items-center"
      data-design="back-row"
    >
      <MailLink
        aria-keyshortcuts="Escape"
        aria-label={`Back to ${label}`}
        className="flex h-6.5 items-center gap-1.5 rounded-sm pr-2 pl-1.5 outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/40"
        go={BACK}
        onClick={() => {
          if (threadId !== null && pane === null) {
            returnToList(threadId, view);
          }
        }}
      >
        <ArrowLeftIcon className="size-3.5 text-icon" />
        <span className="font-medium text-ink-muted text-label leading-4">
          {label}
        </span>
        <Kbd>Esc</Kbd>
      </MailLink>
      <span className="flex-1" />
      {position === null ? (
        <span aria-hidden className="h-4 w-9.5" />
      ) : (
        <span
          className="font-medium text-ink-faint text-xs tabular-nums leading-4"
          data-design="counter"
        >
          {position.index} of {position.total}
        </span>
      )}
    </div>
  );
}
