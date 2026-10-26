import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  ACTIVE_TAB_MARK,
  TAB_MARK,
  TAB_TITLE,
} from "@/components/tabs/tab-styles";

export function TabFace({
  active,
  mark,
  title,
}: {
  readonly active: boolean;
  readonly mark: ReactNode;
  readonly title: string;
}) {
  return (
    <>
      <span className={cn(TAB_MARK, active && ACTIVE_TAB_MARK)}>{mark}</span>
      <span className={TAB_TITLE} dir="auto">
        {title}
      </span>
    </>
  );
}
