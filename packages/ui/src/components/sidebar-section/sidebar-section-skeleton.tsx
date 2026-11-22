import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ComponentProps } from "react";

export function SidebarSectionSkeleton({
  children,
  label,
  ...props
}: ComponentProps<"div"> & { readonly label: string }) {
  return (
    <div aria-label={label} role="status" {...props}>
      <SkeletonScope>{children}</SkeletonScope>
    </div>
  );
}
