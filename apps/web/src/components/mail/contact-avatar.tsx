import { Avatar, AvatarFallback } from "@avazal/ui/components/avatar";
import { initials } from "@avazal/ui/lib/initials";
import { cn } from "@avazal/ui/lib/utils";
import { avatarTone } from "@/mail/avatar-tone";

const SIZES = {
  sm: "size-5 text-[9px] leading-3",
  md: "size-7 text-[11px] leading-[14px]",
} as const;

export function ContactAvatar({
  name,
  email,
  owner = false,
  size = "sm",
  className,
}: {
  readonly name: string;
  readonly email: string;
  readonly owner?: boolean;
  readonly size?: keyof typeof SIZES;
  readonly className?: string;
}) {
  return (
    <Avatar className={cn("after:hidden", SIZES[size], className)}>
      <AvatarFallback
        className={cn(
          "font-semibold text-[length:inherit] leading-[inherit]",
          avatarTone(email, owner)
        )}
      >
        {initials(name, email)}
      </AvatarFallback>
    </Avatar>
  );
}
