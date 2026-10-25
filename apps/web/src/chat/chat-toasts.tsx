import { CheckIcon } from "@/components/mail/nav-icons";
import { panelToasts } from "@/mail/panel-toasts";

const NOTICE_MS = 3000;

export const showChatNotice = (id: string, title: string, detail = "") =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <div aria-live="polite" className="contents" role="status">
          <CheckIcon className="size-3.75 shrink-0 text-icon" />
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-label leading-4">
            <span className="shrink-0 font-medium text-ink-secondary">
              {title}
            </span>
            <span className="truncate text-ink-muted">{detail}</span>
          </p>
        </div>
      ),
    },
    NOTICE_MS
  );
