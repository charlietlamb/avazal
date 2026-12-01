import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function PaneState({
  children,
  icon: Glyph,
  line,
  title,
}: {
  readonly children?: ReactNode;
  readonly icon: Icon;
  readonly line?: string;
  readonly title: string;
}) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center pb-16 text-center"
      data-design="pane-state"
    >
      <span className="flex size-10 items-center justify-center rounded-lg bg-alpha-4 ring-[0.5px] ring-tab-edge ring-inset">
        <Glyph aria-hidden className="size-4 text-ink" weight="bold" />
      </span>
      <h2 className="mt-4 font-semibold text-ink text-title leading-5 tracking-[-0.011em]">
        {title}
      </h2>
      {line === undefined ? null : (
        <p className="mt-1.5 text-ink-muted text-label leading-4.5">{line}</p>
      )}
      {children === undefined ? null : <div className="mt-4">{children}</div>}
    </div>
  );
}
