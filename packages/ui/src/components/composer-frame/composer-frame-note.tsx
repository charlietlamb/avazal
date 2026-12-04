import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const TONE = {
  muted: "text-ink-muted",
  destructive: "text-destructive",
} as const;

export function ComposerFrameNote({
  className,
  tone,
  ...props
}: ComponentProps<"p"> & { readonly tone: keyof typeof TONE }) {
  return (
    <p
      className={cn(
        "flex min-h-8 items-center gap-2 rounded-row px-2.5 py-1.5 text-label leading-4",
        TONE[tone],
        className
      )}
      {...props}
    />
  );
}
