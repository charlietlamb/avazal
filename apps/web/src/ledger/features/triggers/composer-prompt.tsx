import { Textarea } from "@avazal/ui/components/inputs/textarea";
import type { ComponentProps } from "react";

export function ComposerPrompt(props: ComponentProps<"textarea">) {
  return (
    <div className="px-3.5 pt-3.5 pb-4.5">
      <Textarea
        className="block min-h-10.5 text-ink-body text-sm/5.25 placeholder:text-ink-faint"
        rows={1}
        variant="composer"
        {...props}
      />
    </div>
  );
}
