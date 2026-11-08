import {
  AVATAR_STACK,
  type AvatarStackSize,
} from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function AvatarStack({
  className,
  size = 20,
  ...props
}: ComponentProps<"span"> & { readonly size?: AvatarStackSize }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center",
        AVATAR_STACK[size],
        className
      )}
      {...props}
    />
  );
}
