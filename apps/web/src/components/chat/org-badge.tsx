import type { ChatOrg } from "@avazal/schema/chat";
import { ContactAvatar } from "@/components/mail/contact-avatar";

export function OrgBadge({ org }: { readonly org: ChatOrg }) {
  return (
    <span className="flex h-5 shrink-0 items-center gap-1.25 rounded-item pr-1.5 pl-0.75 shadow-line">
      <ContactAvatar
        className="size-3.5 rounded-xs font-bold text-4xs leading-2.5"
        email={org.externalId}
        image={org.iconUrl}
        name={org.name}
        size="xs"
      />
      <span className="font-medium text-2xs text-ink-secondary leading-3.5">
        {org.name}
      </span>
    </span>
  );
}
