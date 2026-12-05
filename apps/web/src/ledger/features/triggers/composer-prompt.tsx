import type { ComponentProps } from "react";

export function ComposerPrompt(props: ComponentProps<"textarea">) {
  return (
    <div className="px-3.5 pt-3.5 pb-4.5">
      <textarea
        className="block min-h-10.5 w-full resize-none bg-transparent text-ink-body text-sm/5.25 outline-none [field-sizing:content] placeholder:text-ink-faint"
        rows={1}
        {...props}
      />
    </div>
  );
}
