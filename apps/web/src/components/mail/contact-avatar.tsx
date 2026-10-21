import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@avazal/ui/components/avatar";
import { initials } from "@avazal/ui/lib/initials";
import { cn } from "@avazal/ui/lib/utils";
import { avatarTone } from "@/mail/avatar-tone";

const SIZES = {
  xs: { className: "size-4 text-[9px] leading-3", letters: 1 },
  row: { className: "size-[18px] text-[10px] leading-3", letters: 1 },
  user: { className: "size-6 text-[11px] leading-[14px]", letters: 1 },
  sm: { className: "size-5 text-[10px] leading-3", letters: 1 },
  md: { className: "size-7 text-[11px] leading-[14px]", letters: 2 },
  lg: { className: "size-10 text-sm leading-5", letters: 2 },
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
    <Avatar className={cn("after:hidden", sizeClass, className)}>
      {image ? (
        <AvatarImage alt="" className="rounded-[inherit]" src={image} />
      ) : null}
      <AvatarFallback
        className={cn(
          "rounded-[inherit] font-semibold text-[length:inherit] leading-[inherit]",
          avatarTone(email, owner)
        )}
      >
        {initials(name, email, letters)}
      </AvatarFallback>
    </Avatar>
  );
}
