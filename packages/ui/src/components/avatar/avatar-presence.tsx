import {
  AVATAR_PRESENCE,
  type AvatarPresenceStatus,
} from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function AvatarPresence({
  className,
  status,
  ...props
}: ComponentProps<"span"> & { readonly status: AvatarPresenceStatus }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-tile",
        AVATAR_PRESENCE[status],
        className
      )}
      {...props}
    />
  );
}
