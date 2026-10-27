import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@avazal/ui/components/avatar";
import { initials } from "@avazal/ui/lib/initials";
import { cn } from "@avazal/ui/lib/utils";
import { avatarTone } from "@/mail/avatar-tone";

const SIZES = {
  xs: { className: "size-4 text-4xs leading-3", letters: 1 },
  row: { className: "size-4.5 text-3xs leading-3", letters: 1 },
  user: { className: "size-6 text-2xs leading-3.5", letters: 1 },
  sm: { className: "size-5 text-3xs leading-3", letters: 1 },
  md: { className: "size-7 text-2xs leading-3.5", letters: 2 },
  message: { className: "size-9 text-sm leading-5", letters: 1 },
  lg: { className: "size-10 text-sm leading-5", letters: 2 },
  xl: { className: "size-18 text-jumbo leading-9", letters: 1 },
} as const;

export type ContactAvatarSize = keyof typeof SIZES;

export function ContactAvatar({
  name,
  email,
  image = null,
  owner = false,
  size = "sm",
  className,
}: {
  readonly name: string;
  readonly email: string;
  readonly image?: string | null;
  readonly owner?: boolean;
  readonly size?: ContactAvatarSize;
  readonly className?: string;
}) {
  const { className: sizeClass, letters } = SIZES[size];
  return (
    <Avatar
      className={cn(
        "after:avatar-edge font-medium after:rounded-[inherit] after:border-0 after:mix-blend-normal",
        sizeClass,
        className
      )}
    >
      {image ? (
        <AvatarImage alt="" className="rounded-[inherit]" src={image} />
      ) : null}
      <AvatarFallback
        className={cn(
          "rounded-[inherit] text-[length:inherit] leading-[inherit] [font-weight:inherit]",
          avatarTone(email, owner)
        )}
      >
        {initials(name, email, letters)}
      </AvatarFallback>
    </Avatar>
  );
}
