import { tagVariants } from "@avazal/ui/lib/tag-variants";
import { XIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { parseAddress } from "@/mail/addresses";
import { recipientName } from "@/mail/compose-summary";

export function RecipientChip({
  recipient,
  onRemove,
}: {
  readonly recipient: string;
  readonly onRemove?: () => void;
}) {
  const { email } = parseAddress(recipient);
  const name = recipientName(recipient);
  return (
    <span
      className={tagVariants({ className: "group/chip", size: "person" })}
      title={email}
    >
      <ContactAvatar email={email} name={name} size="xs" />
      <span className="text-ink-body">{name}</span>
      {onRemove === undefined ? null : (
        <button
          aria-label={`Remove ${name}`}
          className="-ml-1 flex pointer-coarse:w-3.5 w-0 items-center justify-center overflow-hidden text-ink-faint opacity-0 pointer-coarse:opacity-100 outline-none transition-[width,opacity] duration-150 hover:text-ink focus-visible:w-3.5 focus-visible:opacity-100 group-hover/chip:w-3.5 group-hover/chip:opacity-100"
          onClick={onRemove}
          type="button"
        >
          <XIcon className="size-3" weight="bold" />
        </button>
      )}
    </span>
  );
}
