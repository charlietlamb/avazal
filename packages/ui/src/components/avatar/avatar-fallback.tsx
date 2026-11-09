import {
  AVATAR_TONE,
  type AvatarTone,
} from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";

/* A photo that is still loading holds a blank tile, so initials only stand in for a missing or broken photo. */
const loading = (state: AvatarPrimitive.Fallback.State) =>
  state.imageLoadingStatus === "loading";

export function AvatarFallback({
  children,
  className,
  tone,
  ...props
}: Omit<AvatarPrimitive.Fallback.Props, "className" | "render"> & {
  readonly className?: string;
  readonly tone: AvatarTone;
}) {
  return (
    <AvatarPrimitive.Fallback
      className={(state) =>
        cn(
          "flex size-full items-center justify-center rounded-[inherit] text-[length:inherit] leading-[inherit] [font-weight:inherit]",
          loading(state) ? "bg-avatar-gray" : AVATAR_TONE[tone],
          className
        )
      }
      render={(fallback, state) => (
        <span {...fallback}>{loading(state) ? null : children}</span>
      )}
      {...props}
    />
  );
}
