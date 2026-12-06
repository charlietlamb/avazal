import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ReactNode } from "react";
import { inboxGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function InboxEmpty({ children }: { readonly children: ReactNode }) {
  return (
    <EmptyState
      className="justify-center-safe grow basis-0 overflow-y-auto py-6"
      variant="art"
    >
      <div
        aria-hidden
        className="flex size-7 items-center justify-center rounded-lg text-ink-subtle shadow-[inset_0_0_0_1px_var(--color-border)]"
      >
        <Icon glyph={inboxGlyph} size={14} />
      </div>
      <EmptyState.Title className="font-semibold text-ink text-title">
        {children}
      </EmptyState.Title>
    </EmptyState>
  );
}
