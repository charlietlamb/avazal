import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ReactNode } from "react";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { Icon } from "@/ledger/components/icon/icon";

export function PaneEmpty({
  glyph,
  title,
  children,
}: {
  readonly children?: ReactNode;
  readonly glyph: Glyph;
  readonly title: ReactNode;
}) {
  return (
    <EmptyState
      className="justify-center-safe grow basis-0 overflow-y-auto py-6"
      variant="art"
    >
      <div
        aria-hidden
        className="flex size-7 items-center justify-center rounded-lg text-ink-subtle shadow-[inset_0_0_0_1px_var(--color-border)]"
      >
        <Icon glyph={glyph} size={14} />
      </div>
      <EmptyState.Title className="font-semibold text-ink text-title">
        {title}
      </EmptyState.Title>
      {children ? <EmptyState.Actions>{children}</EmptyState.Actions> : null}
    </EmptyState>
  );
}
