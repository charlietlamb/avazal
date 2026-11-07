import type { ChatOrg } from "@avazal/schema/chat/chat";
import { Badge } from "@avazal/ui/components/badge/badge";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/contacts/contact-avatar";

const BADGE = {
  sm: {
    tile: "size-3 rounded-2xs text-badge leading-2",
    name: "text-2xs leading-3.5",
  },
  md: {
    tile: "size-3.5 rounded-tile text-4xs leading-2.5",
    name: "text-xs",
  },
} as const;

export type OrgBadgeSize = keyof typeof BADGE;

export function OrgIcon({
  className,
  org,
}: {
  readonly className?: string;
  readonly org: ChatOrg;
}) {
  return (
    <ContactAvatar
      className={cn("font-semibold", className)}
      email={org.externalId}
      image={org.iconUrl}
      name={org.name}
      size={16}
    />
  );
}

export function OrgBadge({
  className,
  org,
  size = "md",
}: {
  readonly className?: string;
  readonly org: ChatOrg;
  readonly size?: OrgBadgeSize;
}) {
  const look = BADGE[size];
  return (
    <Badge className={className} size={size} variant="org">
      <OrgIcon className={look.tile} org={org} />
      <span
        className={cn("truncate font-medium text-ink-secondary", look.name)}
      >
        {org.name}
      </span>
    </Badge>
  );
}
