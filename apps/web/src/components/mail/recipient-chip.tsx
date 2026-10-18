import type { Contact } from "@avazal/schema/mail";
import { XIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";

export function RecipientChip({
  contact,
  onRemove,
}: {
  readonly contact: Contact;
  readonly onRemove: () => void;
}) {
  return (
    <span
      className="group/chip flex h-6 shrink-0 items-center gap-1.5 rounded-xl bg-selected pr-2 pl-1"
      title={contact.email}
    >
      <ContactAvatar contact={contact} size="xs" />
      <span className="text-[13px] text-ink leading-4">{contact.name}</span>
      <button
        aria-label={`Remove ${contact.name}`}
        className="-ml-1 flex w-0 items-center justify-center overflow-hidden text-ink-faint opacity-0 outline-none transition-[width,opacity] duration-150 hover:text-ink focus-visible:w-3.5 focus-visible:opacity-100 group-hover/chip:w-3.5 group-hover/chip:opacity-100"
        onClick={onRemove}
        type="button"
      >
        <XIcon className="size-3" weight="bold" />
      </button>
    </span>
  );
}
