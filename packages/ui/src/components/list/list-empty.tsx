import { EmptyState } from "@avazal/ui/components/empty-state";
import type { ComponentProps } from "react";

export function ListEmpty(props: ComponentProps<typeof EmptyState>) {
  return (
    <li className="flex flex-col">
      <EmptyState {...props} />
    </li>
  );
}
