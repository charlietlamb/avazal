import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailLink } from "@/components/mail/mail-link";
import { CloseIcon } from "@/components/mail/nav-icons";
import { senderName } from "@/mail/addresses";
import type { ThreadTab as Tab } from "@/mail/thread-tabs";

export function ThreadTab({
  active,
  onClose,
  photo,
  tab,
}: {
  readonly active: boolean;
  readonly onClose: () => void;
  readonly photo: string | null;
  readonly tab: Tab;
}) {
  return (
    <li
      className={cn(
        "group/tab flex h-7 min-w-0 max-w-60 shrink items-center gap-2 rounded-sm pr-2.5 pl-2 text-ink-muted hover:bg-alpha-4",
        active && "bg-selected text-ink hover:bg-selected"
      )}
      data-design="thread-tab"
    >
      <MailLink
        aria-current={active ? "page" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-2 font-medium text-[13px] leading-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        go={{ thread: tab.id }}
      >
        <ContactAvatar
          className="rounded-[3px]"
          email={tab.fromEmail}
          image={photo}
          name={senderName(tab.from, tab.fromEmail)}
          size="xs"
        />
        <span className="truncate" dir="auto">
          {tab.subject || "(no subject)"}
        </span>
      </MailLink>
      <button
        aria-label={`Close ${tab.subject || "tab"}`}
        className={cn(
          "relative flex size-2.5 shrink-0 items-center justify-center text-ink-faint outline-none after:absolute after:-inset-1 hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring/30",
          active ? "flex" : "hidden group-hover/tab:flex"
        )}
        onClick={onClose}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}
