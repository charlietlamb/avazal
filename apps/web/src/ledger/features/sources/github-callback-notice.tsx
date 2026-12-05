import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

const MESSAGES = {
  connected: "GitHub setup complete. Check the installation status below.",
  approval:
    "GitHub setup is waiting for an organization owner to approve the installation.",
  cancelled: "GitHub setup was cancelled.",
  failed: "GitHub setup couldn’t be verified. Try connecting again.",
  manual: "Retire manual GitHub webhooks before connecting the GitHub App.",
  owner:
    "Ask the GitHub account owner or a GitHub organization owner to connect this installation.",
  conflict: "This GitHub installation is already linked to another workspace.",
} satisfies Record<NonNullable<SourcesSearch["github"]>, string>;

export function GitHubCallbackNotice() {
  const { search, update } = useSourcesSearch();
  return search.github ? (
    <div className="mb-3 flex items-center gap-3 rounded-md bg-alpha-4 px-3 py-2 text-ink text-label/4.5">
      <p className="grow" role="status">
        {MESSAGES[search.github]}
      </p>
      <IconButton
        aria-label="Dismiss GitHub setup message"
        glyph={closeGlyph}
        onClick={() => update({ github: undefined }, true)}
        size={14}
      />
    </div>
  ) : null;
}
