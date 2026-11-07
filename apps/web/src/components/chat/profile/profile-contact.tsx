import type { Member } from "@avazal/schema/chat/chat";
import { ContactRow } from "@/components/chat/profile/contact-row";
import { FieldIcon, MailIcon } from "@/components/chat/profile/profile-icons";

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
