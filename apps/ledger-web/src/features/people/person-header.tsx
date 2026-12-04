import { Link } from "@tanstack/react-router";
import { IconButton } from "@/components/controls/icon-button";
import {
  chevronRightGlyph,
  moreGlyph,
} from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";
import { Panel } from "@/components/panel/panel";

export function PersonHeader({ name }: { readonly name: string }) {
  return (
    <Panel.Header>
      <Link className="text-ink-muted text-sm/5 outline-none" to="/people">
        People
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <Panel.Title>{name}</Panel.Title>
      <div className="grow basis-0" />
      <IconButton aria-label="More" glyph={moreGlyph} />
    </Panel.Header>
  );
}
