import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { CSSProperties, MouseEvent } from "react";
import { HashIcon, LockIcon } from "@/components/chat/chat-icons";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { CloseIcon } from "@/components/mail/nav-icons";
import {
  ACTIVE_TAB,
  TAB,
  TAB_CLOSE,
  TAB_TITLE,
} from "@/components/shell/tab-styles";
import type { ChatTab } from "@/mail/thread-tabs";
import { chatTabSearch } from "@/mail/use-open-tab";

export function ChatTabMark({ tab }: { readonly tab: ChatTab }) {
  if (tab.glyph === "channel") {
    return <HashIcon className="shrink-0 text-ink-faint" />;
  }
  if (tab.glyph === "private") {
    return <LockIcon className="shrink-0 text-ink-faint" />;
  }
  return (
    <ContactAvatar
      className="rounded-xs"
      email={tab.title}
      image={tab.image}
      name={tab.title}
      size="xs"
    />
  );
}

export function ChatStripTab({
  active,
  onClose,
  style,
  tab,
}: {
  readonly active: boolean;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
  readonly style?: CSSProperties;
  readonly tab: ChatTab;
}) {
  return (
    <li
      className={cn(TAB, active && ACTIVE_TAB)}
      data-design="chat-tab"
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          onClose(event);
        }
      }}
      style={style}
      title={tab.title}
    >
      <Link
        aria-current={active ? "page" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        search={chatTabSearch(tab)}
        to="/chat"
      >
        <ChatTabMark tab={tab} />
        <span className={TAB_TITLE} dir="auto">
          {tab.title}
        </span>
      </Link>
      <button
        aria-label={`Close ${tab.title}`}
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
