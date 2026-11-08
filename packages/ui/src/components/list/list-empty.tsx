import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ComponentProps } from "react";

export function ListEmpty({
  variant = "list",
  ...props
}: ComponentProps<typeof EmptyState>) {
  return (
    <li className="flex flex-col">
      <EmptyState variant={variant} {...props} />
    </li>
  );
}
