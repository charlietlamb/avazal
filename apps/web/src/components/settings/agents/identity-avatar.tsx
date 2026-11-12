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

export function IdentityAvatar({
  avatarUrl,
  handle,
  name,
  picture,
  size = 28,
}: {
  readonly avatarUrl: string | null;
  readonly handle: string;
  readonly name: string;
  readonly picture: IdentityPicture;
  readonly size?: AvatarSize;
}) {
  return (
    <Avatar className="rounded-tile" size={size}>
      <Avatar.Image alt="" src={avatarUrl ?? picturePath(picture)} />
      <Avatar.Fallback tone={avatarToneFor(handle)}>
        {initials(name, handle, AVATAR_SIZE[size].letters)}
      </Avatar.Fallback>
    </Avatar>
  );
}
