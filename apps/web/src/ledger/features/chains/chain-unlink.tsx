import type { ConfirmedLink } from "@/ledger/api/contract/chain";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { useLinkDecision } from "@/ledger/features/suggestions/use-link-decision";

export function ChainUnlink({
  label,
  links,
}: {
  readonly label: string;
  readonly links: readonly ConfirmedLink[];
}) {
  const { choose, pending } = useLinkDecision();
  return (
    <IconButton
      aria-label={`Remove ${label} from this chain`}
      className="size-6"
      disabled={pending}
      glyph={closeGlyph}
      onClick={() =>
        choose({
          decision: "reject",
          links,
          restore: "confirm",
          title: "Removed from this chain",
        })
      }
      size={14}
    />
  );
}
