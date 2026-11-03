import type { Member } from "@avazal/schema/chat";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { copyWithNotice } from "@/chat/chat-toasts";
import { FieldIcon, MailIcon } from "@/components/chat/profile/profile-icons";

function ContactRow({
  icon,
  label,
  value,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2.5">
      <span className="flex w-3.5 shrink-0 justify-center text-icon">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-ink-body text-label">
        {value}
      </span>
      <button
        aria-label={`Copy ${label}`}
        className={cn(
          "rounded-tile text-ink-faint text-xs leading-5 outline-none hover:text-ink-secondary",
          FOCUS_RING
        )}
        onClick={() =>
          copyWithNotice(`copy:${label}`, `${label} copied`, value).catch(
            () => undefined
          )
        }
        type="button"
      >
        Copy
      </button>
    </div>
  );
}

export function ProfileContact({ member }: { readonly member: Member }) {
  if (member.email === null && member.fields.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col border-border border-t pt-1.5">
      <h3 className="pt-2.5 pb-1 font-medium text-ink-faint text-xs">
        Contact information
      </h3>
      {member.email === null ? null : (
        <ContactRow icon={<MailIcon />} label="Email" value={member.email} />
      )}
      {member.fields.map((field) => (
        <ContactRow
          icon={<FieldIcon />}
          key={`${field.label}:${field.value}`}
          label={field.label}
          value={field.value}
        />
      ))}
    </div>
  );
}
