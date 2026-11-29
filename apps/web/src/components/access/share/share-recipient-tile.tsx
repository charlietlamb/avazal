import type { Grantee } from "@avazal/schema/access/object-ref";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import {
  AVATAR_SIZE,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { cn } from "@avazal/ui/lib/utils";

const TILE = {
  16: "size-4 rounded-tile text-3xs leading-3",
  18: "size-4.5 rounded-tile text-3xs leading-3",
  24: "size-6 rounded-item text-xs leading-4",
} as const;

const BOX = "flex shrink-0 items-center justify-center";

export function ShareRecipientTile({
  className,
  image,
  name,
  size,
  to,
}: {
  readonly className?: string;
  readonly image: string | null;
  readonly name: string;
  readonly size: keyof typeof TILE;
  readonly to: Grantee;
}) {
  switch (to._tag) {
    case "Conversation":
      return (
        <span
          aria-hidden
          className={cn(
            BOX,
            TILE[size],
            "bg-alpha-8 font-medium text-ink-muted",
            className
          )}
        >
          #
        </span>
      );
    case "Organization":
      return (
        <span
          aria-hidden
          className={cn(
            BOX,
            TILE[size],
            "bg-ink font-bold text-panel",
            className
          )}
        >
          {initials(name, "", 1)}
        </span>
      );
    default:
      return (
        <Avatar className={cn(TILE[size], className)} size={size}>
          {image === null ? null : <Avatar.Image alt="" src={image} />}
          <Avatar.Fallback tone={avatarToneFor(to.userId)}>
            {initials(name, "", AVATAR_SIZE[size].letters)}
          </Avatar.Fallback>
        </Avatar>
      );
  }
}
