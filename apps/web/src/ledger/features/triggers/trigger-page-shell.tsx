import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";

export function TriggerPageShell({
  title,
  actions,
  sidebar,
  children,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly sidebar: ReactNode;
  readonly title: string;
}) {
  return (
    <Panel>
      <Panel.Header>
        <Link className="text-ink-muted text-sm/5" to="/triggers">
          Triggers
        </Link>
        <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
        <Panel.Title>{title}</Panel.Title>
        <div className="grow basis-0" />
        {actions}
      </Panel.Header>
      <div className="flex min-h-0 grow basis-0">
        <div className="flex min-w-0 grow basis-0 flex-col overflow-y-auto px-14 pt-9">
          {children}
        </div>
        <aside className="flex w-75 shrink-0 flex-col px-6 pt-9">
          <h3 className="flex h-7 items-center font-medium text-ink-faint text-xs/4">
            Properties
          </h3>
          {sidebar}
        </aside>
      </div>
    </Panel>
  );
}
