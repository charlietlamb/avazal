import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";

export function PersonHeader({
  name,
  children,
}: {
  readonly name: string;
  readonly children?: ReactNode;
}) {
  return (
    <Panel.Header>
      <Link className="text-ink-muted text-sm/5 outline-none" to="/people">
        People
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <Panel.Title>{name}</Panel.Title>
      {children}
    </Panel.Header>
  );
}
