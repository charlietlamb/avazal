import { AvatarFallback } from "@avazal/ui/components/avatar/avatar-fallback";
import { AvatarImage } from "@avazal/ui/components/avatar/avatar-image";
import { AvatarPresence } from "@avazal/ui/components/avatar/avatar-presence";
import { AvatarRoot } from "@avazal/ui/components/avatar/avatar-root";
import { AvatarStack } from "@avazal/ui/components/avatar/avatar-stack";

export const Avatar = Object.assign(AvatarRoot, {
  Fallback: AvatarFallback,
  Image: AvatarImage,
  Presence: AvatarPresence,
  Stack: AvatarStack,
});
