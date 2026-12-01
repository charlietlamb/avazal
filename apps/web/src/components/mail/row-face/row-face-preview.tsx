import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function RowFacePreview({
  children,
  className,
  dir,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly dir?: "auto";
}) {
  return (
    <List.Text className={cn("text-ink-subtle", className)} dir={dir}>
      {children}
    </List.Text>
  );
}
