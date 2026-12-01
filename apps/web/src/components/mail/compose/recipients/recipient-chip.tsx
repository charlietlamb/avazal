import { tagVariants } from "@avazal/ui/lib/styles/buttons/tag-variants";
import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { displayName, parseAddress } from "@/mail/compose/recipients/addresses";

export function RecipientChip({
  recipient,
  onRemove,
}: {
  readonly recipient: string;
  readonly onRemove?: () => void;
}) {
  const { email } = parseAddress(recipient);
  const name = displayName(recipient);
  return (
    <span
      className={cn(
        tagVariants({ size: "person" }),
        "group/chip bg-chip px-2 pl-1 shadow-none"
      )}
      title={email}
    >
      <ContactAvatar
        className="rounded-tile"
        email={email}
        name={name}
        size={16}
      />
      <span className="font-medium text-ink leading-4.5">{name}</span>
      {onRemove === undefined ? null : (
        <button
          aria-label={`Remove ${name}`}
          className="-ml-1 flex w-3.5 shrink-0 items-center justify-center text-ink-faint opacity-0 pointer-coarse:opacity-100 outline-none transition-[color,opacity] duration-exit ease-out hover:text-ink focus-visible:opacity-100 focus-visible:duration-enter group-hover/chip:opacity-100 group-hover/chip:duration-enter"
          onClick={onRemove}
          type="button"
        >
          <XIcon className="size-3" weight="bold" />
        </button>
      )}
    </span>
  );
}
