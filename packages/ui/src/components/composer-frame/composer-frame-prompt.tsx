import { useComposerFrameVariant } from "@avazal/ui/components/composer-frame/composer-frame-variant";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function ComposerFramePrompt({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex px-4 pt-2",
        useComposerFrameVariant() === "well" ? "pb-3" : "pb-1.5"
      )}
    >
      {children}
    </div>
  );
}
