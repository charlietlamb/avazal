import { Input } from "@avazal/ui/components/inputs/input";
import type { ComponentProps } from "react";

export function ComposerTitle(props: ComponentProps<"input">) {
  return (
    <Input
      className="block w-full font-semibold text-heading/7.5 tracking-[-0.02em] placeholder:text-ink-faint"
      variant="inline"
      {...props}
    />
  );
}
