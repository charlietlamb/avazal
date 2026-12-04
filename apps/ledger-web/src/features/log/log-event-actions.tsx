import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { EventView } from "@/api/contract/event";
import type { SourceSummary } from "@/api/contract/source";
import { Button } from "@/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/components/controls/button-styles";
import { refLinkGlyph } from "@/components/icon/glyphs/log-glyphs";
import { Icon } from "@/components/icon/icon";
import { chainKeyOf } from "@/features/chains/chain-key-of";

const copyJson = (event: EventView) =>
  navigator.clipboard.writeText(JSON.stringify(event, null, 2));

export function LogEventActions({
  event,
  source,
}: {
  readonly event: EventView;
  readonly source: SourceSummary;
}) {
  const chainId = chainKeyOf(event);
  return (
    <div className="mt-2.5 flex items-center gap-1.5">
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
