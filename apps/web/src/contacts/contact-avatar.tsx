import { Avatar } from "@avazal/ui/components/avatar/avatar";
import {
  AVATAR_SIZE,
  type AvatarSize,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { ContactPhoto } from "@/contacts/contact-photo";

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
  const fallback = (
    <Avatar.Fallback tone={owner ? "teal" : avatarToneFor(email.toLowerCase())}>
      {initials(name, email, AVATAR_SIZE[size].letters)}
    </Avatar.Fallback>
  );
  return (
    <Avatar className={className} size={size}>
      {image ? (
        <ContactPhoto fallback={fallback} key={image} size={size} src={image} />
      ) : (
        fallback
      )}
    </Avatar>
  );
}
