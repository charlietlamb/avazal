import type { ComponentProps } from "react";

export function ComposerTitle(props: ComponentProps<"input">) {
  return (
    <input
      className="block w-full bg-transparent font-semibold text-heading/7.5 text-ink tracking-[-0.02em] outline-none placeholder:text-ink-faint"
      {...props}
    />
  );
}
