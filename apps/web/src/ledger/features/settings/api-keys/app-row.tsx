import type { ConnectedApp } from "@/ledger/api/contract/access";
import { AppIcon } from "@/ledger/components/app-icon/app-icon";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { describeAccess } from "@/ledger/features/settings/describe-access";
import { formatAgo } from "@/ledger/features/settings/format-ago";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function AppRow({ app }: { readonly app: ConnectedApp }) {
  return (
    <Settings.Item>
      <div className="flex w-5 shrink-0 items-center justify-center">
        <AppIcon kind={app.kind} />
      </div>
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {app.name}
      </span>
      <span className="w-30 shrink-0 text-ink-secondary text-label/4.5">
        {describeAccess(app.access)}
      </span>
      <span className="w-22 shrink-0 text-right text-ink-muted text-label/4.5">
        {formatAgo(app.lastUsedAt)}
      </span>
      <IconButton aria-label={`${app.name} actions`} glyph={moreGlyph} />
    </Settings.Item>
  );
}
