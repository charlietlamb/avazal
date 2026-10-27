import type { ChatOrg } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";

const BADGE = {
  sm: {
    badge: "h-4 gap-1 rounded-tile pr-1.25 pl-0.5",
    tile: "size-3 rounded-2xs text-badge leading-2",
    name: "text-2xs leading-3.5",
  },
  md: {
    badge: "h-5 gap-1.25 rounded-sm pr-1.75 pl-0.75",
    tile: "size-3.5 rounded-tile text-4xs leading-2.5",
    name: "text-xs",
  },
} as const;

export type OrgBadgeSize = keyof typeof BADGE;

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
    <span
      className={cn(
        "flex shrink-0 items-center bg-alpha-4 ring-1 ring-border ring-inset",
        look.badge,
        className
      )}
    >
      <ContactAvatar
        className={cn("font-semibold", look.tile)}
        email={org.externalId}
        image={org.iconUrl}
        name={org.name}
        size="xs"
      />
      <span
        className={cn("truncate font-medium text-ink-secondary", look.name)}
      >
        {org.name}
      </span>
    </span>
  );
}
