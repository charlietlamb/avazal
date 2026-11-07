import { Avatar } from "@avazal/ui/components/avatar/avatar";
import {
  AVATAR_SIZE,
  type AvatarSize,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";

export function ContactAvatar({
  className,
  email,
  image = null,
  name,
  owner = false,
  size = 20,
}: {
  readonly className?: string;
  readonly email: string;
  readonly image?: string | null;
  readonly name: string;
  readonly owner?: boolean;
  readonly size?: AvatarSize;
}) {
  return (
    <Avatar className={className} size={size}>
      {image ? <Avatar.Image alt="" src={image} /> : null}
      <Avatar.Fallback
        tone={owner ? "teal" : avatarToneFor(email.toLowerCase())}
      >
        {initials(name, email, AVATAR_SIZE[size].letters)}
      </Avatar.Fallback>
    </Avatar>
  );
}
