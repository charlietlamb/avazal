import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailLink } from "@/components/mail/mail-link";
import { senderName } from "@/mail/addresses";
import type { ThreadTab as Tab } from "@/mail/thread-tabs";

export function ThreadTab({
  active,
  onClose,
  tab,
}: {
  readonly active: boolean;
  readonly onClose: () => void;
  readonly tab: Tab;
}) {
  return (
    <li
      className={cn(
        "group/tab flex h-7 min-w-0 max-w-52 shrink items-center rounded-sm text-ink-secondary hover:bg-selected/60",
        active && "bg-selected text-ink"
      )}
    >
      <MailLink
        aria-current={active ? "page" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-2 pl-2 font-medium text-[13px] leading-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        go={{ thread: tab.id }}
      >
        <ContactAvatar
          className="rounded-[3px]"
          email={tab.fromEmail}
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
          "mr-1 ml-1 flex size-[18px] shrink-0 items-center justify-center rounded-[4px] text-ink-faint outline-none hover:bg-selected hover:text-ink-secondary focus-visible:opacity-100",
          active ? "opacity-100" : "opacity-0 group-hover/tab:opacity-100"
        )}
        onClick={onClose}
        type="button"
      >
        <XIcon className="size-2.5" weight="bold" />
      </button>
    </li>
  );
}
