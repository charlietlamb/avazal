import { CopyButton } from "@avazal/ui/components/copy-button";
import { SURFACE_FILL } from "@avazal/ui/lib/surface";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function CodeBlock({
  children,
  className,
  copyValue,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly copyValue?: string;
}) {
  const block = (
    <pre
      className={cn(
        "max-h-64 overflow-auto rounded-lg px-3 py-2.5 font-mono text-label leading-[1.7] [font-variation-settings:'wght'_450] [tab-size:2]",
        SURFACE_FILL,
        copyValue !== undefined && "pr-11",
        className
      )}
    >
      {children}
    </pre>
  );

  if (copyValue === undefined) {
    return block;
  }

  return (
    <div className="relative">
      {block}
      <CopyButton
        className="absolute top-1.5 right-1.5"
        label="Copy"
        value={copyValue}
      />
    </div>
  );
}
