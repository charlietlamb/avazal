import type { ReactNode } from "react";
import { PaneMessage } from "@/components/layout/pane-message";

export function ListEmpty({
  description,
  icon,
  title,
}: {
  readonly description: ReactNode;
  readonly icon?: ReactNode;
  readonly title: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 pt-16 pb-10 [&>svg]:size-4.5 [&>svg]:text-ink-faint">
      {icon}
      <PaneMessage description={description} title={title} />
    </div>
  );
}
