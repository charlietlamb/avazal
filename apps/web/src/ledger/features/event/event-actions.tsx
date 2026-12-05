import { formatJson } from "@avazal/ui/lib/text/format-json";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceSummary } from "@/ledger/api/contract/source";
import { showsSampleData } from "@/ledger/api/ledger";
import { Button } from "@/ledger/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { chainKeyOf } from "@/ledger/features/chains/chain-key-of";

const copyJson = (event: EventView) =>
  navigator.clipboard.writeText(formatJson(event).code);

export function EventActions({
  event,
  source,
}: {
  readonly event: EventView;
  readonly source: SourceSummary;
}) {
  const chainId = showsSampleData ? chainKeyOf(event) : undefined;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chainId ? (
        <Link
          className={cn(BUTTON_BASE, BUTTON_VARIANT.outline, "rounded-md")}
          params={{ chainId }}
          to="/chains/$chainId"
        >
          <Icon className="text-ink-muted" glyph={refLinkGlyph} size={13} />
          Open chain
        </Link>
      ) : null}
      {event.url ? (
        <a
          className={cn(BUTTON_BASE, BUTTON_VARIANT.ghost, "rounded-md")}
          href={event.url}
          rel="noreferrer"
          target="_blank"
        >
          View on {source.name}
        </a>
      ) : null}
      <Button
        className="rounded-md"
        onClick={() => copyJson(event)}
        variant="ghost"
      >
        Copy JSON
      </Button>
    </div>
  );
}
