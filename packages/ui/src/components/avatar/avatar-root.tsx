import {
  AVATAR_ROOT,
  AVATAR_SIZE,
  type AvatarSize,
} from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";

export function AvatarRoot({
  className,
  size,
  ...props
}: AvatarPrimitive.Root.Props & { readonly size: AvatarSize }) {
  return (
    <AvatarPrimitive.Root
      className={cn(AVATAR_ROOT, AVATAR_SIZE[size].box, className)}
      {...props}
    />
  );
}
