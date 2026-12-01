import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { ChevronIcon } from "@avazal/ui/components/icons/menu-icons";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { MailboxRow } from "@/components/mail/sidebar/mailbox-row";

export function MailboxGroup({
  mailboxes,
  selected,
}: {
  readonly mailboxes: readonly InboxMailbox[];
  readonly selected: string | undefined;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section
      aria-label="Mailboxes"
      className="mt-3 flex flex-col gap-px"
      data-design="mailboxes"
    >
      <button
        aria-expanded={open}
        className={cn(
          "flex h-7 items-center gap-1.5 rounded-item px-2 font-medium text-ink-faint text-xs leading-4 outline-none",
          FOCUS_RING
        )}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <ChevronIcon
          className={cn("size-2.5 shrink-0", !open && "-rotate-90")}
        />
        Mailboxes
      </button>
      {open ? (
        <SidebarMenu className="gap-px">
          {mailboxes.map((mailbox) => (
            <MailboxRow
              active={mailbox.id === selected}
              key={mailbox.id}
              mailbox={mailbox}
            />
          ))}
        </SidebarMenu>
      ) : null}
    </section>
  );
}
