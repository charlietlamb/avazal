import {
  type IdentityPicture,
  picturePath,
} from "@avazal/schema/agents/identity";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import {
  AVATAR_SIZE,
  type AvatarSize,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { cn } from "@avazal/ui/lib/utils";

export function IdentityAvatar({
  className,
  handle,
  name,
  picture,
  size = 28,
  src,
}: {
  readonly className?: string;
  readonly handle: string;
  readonly name: string;
  readonly picture: IdentityPicture;
  readonly size?: AvatarSize;
  readonly src?: string;
}) {
  return (
    <Avatar className={cn("rounded-tile", className)} size={size}>
      <Avatar.Image alt="" src={src ?? picturePath(picture)} />
      <Avatar.Fallback tone={avatarToneFor(handle)}>
        {initials(name, handle, AVATAR_SIZE[size].letters)}
      </Avatar.Fallback>
    </Avatar>
  );
}
