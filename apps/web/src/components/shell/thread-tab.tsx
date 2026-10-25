import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, MouseEvent } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailLink } from "@/components/mail/mail-link";
import { CloseIcon } from "@/components/mail/nav-icons";
import {
  ACTIVE_TAB,
  TAB,
  TAB_CLOSE,
  TAB_TITLE,
} from "@/components/shell/tab-styles";
import { senderName } from "@/mail/addresses";
import type { ThreadTab as Tab } from "@/mail/thread-tabs";

export function ThreadTab({
  active,
  onClose,
  photo,
  style,
  tab,
}: {
  readonly active: boolean;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
  readonly photo: string | null;
  readonly style?: CSSProperties;
  readonly tab: Tab;
}) {
  return (
    <li
      className={cn(TAB, active && ACTIVE_TAB)}
      data-design="thread-tab"
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          onClose(event);
        }
      }}
      style={style}
      title={tab.subject || "(no subject)"}
    >
      <MailLink
        aria-current={active ? "page" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        go={{ thread: tab.id }}
      >
        <ContactAvatar
          className="rounded-xs"
          email={tab.fromEmail}
          image={photo}
          name={senderName(tab.from, tab.fromEmail)}
          size="xs"
        />
        <span className={TAB_TITLE} dir="auto">
          {tab.subject || "(no subject)"}
        </span>
      </MailLink>
      <button
        aria-label={`Close ${tab.subject || "tab"}`}
        className={cn(
          TAB_CLOSE,
          active
            ? "flex"
            : "hidden group-focus-within/tab:flex group-hover/tab:flex"
        )}
        data-tab-close=""
        onClick={onClose}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}
