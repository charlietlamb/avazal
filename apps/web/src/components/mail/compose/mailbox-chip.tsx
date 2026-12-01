import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";
import { ContactAvatar } from "@/contacts/contact-avatar";

const CHIP =
  "flex h-6 min-w-0 items-center gap-1.5 rounded-item pr-1.5 pl-1 font-medium text-ink text-label leading-4.5";

export function MailboxChip({
  choice = false,
  className,
  email,
  name,
  ...props
}: Omit<ComponentProps<"button">, "children" | "className"> & {
  readonly className?: string;
  readonly choice?: boolean;
  readonly email: string;
  readonly name: string;
}) {
  const content = (
    <>
      <ContactAvatar
        className="rounded-tile"
        email={email}
        name={name || email}
        size={16}
      />
      <span className="truncate">{email}</span>
      {choice ? (
        <CaretDownIcon className="size-2.5 text-icon" weight="bold" />
      ) : null}
    </>
  );
  if (!choice) {
    return <span className={CHIP}>{content}</span>;
  }
  return (
    <button
      type="button"
      {...props}
      className={cn(
        CHIP,
        "outline-none hover:bg-alpha-4 aria-expanded:bg-alpha-4",
        FOCUS_RING,
        className
      )}
    >
      {content}
    </button>
  );
}
