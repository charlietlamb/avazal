import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { PREVIEW, PREVIEW_TEXT } from "@/components/new-tab/recent-card";

export function PlacePreview({
  description,
  mark,
}: {
  readonly description: string;
  readonly mark: ReactNode;
}) {
  return (
    <span className={cn(PREVIEW, "items-center justify-center gap-2.5")}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-alpha-4 text-icon shadow-card [&_svg]:size-4">
        {mark}
      </span>
      <span className={PREVIEW_TEXT}>{description}</span>
    </span>
  );
}
