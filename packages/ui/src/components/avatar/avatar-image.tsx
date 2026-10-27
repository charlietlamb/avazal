import { cn } from "@avazal/ui/lib/utils";
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";

export function AvatarImage({
  className,
  ...props
}: AvatarPrimitive.Image.Props) {
  return (
    <AvatarPrimitive.Image
      className={cn(
        "aspect-square size-full rounded-[inherit] object-cover",
        className
      )}
      {...props}
    />
  );
}
