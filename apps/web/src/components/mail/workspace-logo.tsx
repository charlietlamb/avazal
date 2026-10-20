import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@avazal/ui/components/avatar";
import { initials } from "@avazal/ui/lib/initials";
import { cn } from "@avazal/ui/lib/utils";

const SIZES = {
  sm: "size-5 text-[10px] leading-3",
  lg: "size-10 text-sm leading-5",
} as const;

export function WorkspaceLogo({
  logo,
  name,
  size = "sm",
}: {
  readonly logo?: string | null | undefined;
  readonly name: string;
  readonly size?: keyof typeof SIZES;
}) {
  return (
    <Avatar
      className={cn(
        "rounded-sm bg-panel after:rounded-sm dark:bg-ink",
        SIZES[size]
      )}
    >
      {logo ? (
        <AvatarImage alt="" className="rounded-sm object-contain" src={logo} />
      ) : null}
      <AvatarFallback className="rounded-sm bg-avatar-gray font-semibold text-[length:inherit] text-avatar-gray-foreground leading-[inherit]">
        {initials(name, name, 1)}
      </AvatarFallback>
    </Avatar>
  );
}
