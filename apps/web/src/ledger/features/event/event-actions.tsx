import { useCopy } from "@avazal/ui/hooks/use-copy";
import { formatJson } from "@avazal/ui/lib/text/format-json";
import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceSummary } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import {
  copyGlyph,
  externalGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

const ACTION = cn(BUTTON_BASE, BUTTON_VARIANT.ghost, "group/action pl-2");
const ACTION_ICON = "text-icon group-hover/action:text-ink";

export function EventActions({
  event,
  source,
}: {
  readonly event: EventView;
  readonly source: SourceSummary;
}) {
  const { copied, copy } = useCopy();
  return (
    <div className="flex flex-wrap items-center gap-1">
      {event.url ? (
        <a className={ACTION} href={event.url} rel="noreferrer" target="_blank">
          <Icon className={ACTION_ICON} glyph={externalGlyph} size={14} />
          View on {SOURCE_KIND_LABEL[source.kind]}
        </a>
      ) : null}
      <Button
        className={ACTION}
        onClick={() => copy(formatJson(event).code)}
        variant="ghost"
      >
        <Icon
          className={ACTION_ICON}
          glyph={copied ? checkGlyph : copyGlyph}
          size={14}
        />
        {copied ? "Copied" : "Copy JSON"}
      </Button>
    </div>
  );
}
