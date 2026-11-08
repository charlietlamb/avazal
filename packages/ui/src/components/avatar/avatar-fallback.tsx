import {
  AVATAR_TONE,
  type AvatarTone,
} from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";

export function AvatarFallback({
  className,
  tone,
  ...props
}: AvatarPrimitive.Fallback.Props & { readonly tone: AvatarTone }) {
  return (
    <AvatarPrimitive.Fallback
      className={cn(
        "flex size-full items-center justify-center rounded-[inherit] text-[length:inherit] leading-[inherit] [font-weight:inherit]",
        AVATAR_TONE[tone],
        className
      )}
      {...props}
    />
  );
}
