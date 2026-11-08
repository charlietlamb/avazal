import { List } from "@avazal/ui/components/list/list";
import type { ReactNode } from "react";

export function RowFacePreview({
  children,
  dir,
}: {
  readonly children: ReactNode;
  readonly dir?: "auto";
}) {
  return (
    <List.Text className="text-ink-faint leading-4" dir={dir}>
      {children}
    </List.Text>
  );
}
