import { ListRoot } from "@avazal/ui/components/list/list-root";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ComponentProps } from "react";

export function ListSkeleton({
  label,
  ...props
}: ComponentProps<typeof ListRoot> & { readonly label: string }) {
  return (
    <SkeletonScope>
      <ListRoot aria-label={label} role="status" {...props} />
    </SkeletonScope>
  );
}
