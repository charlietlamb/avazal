import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

type Shown<Result> = Exclude<Result, "connected" | undefined>;

const GITHUB = {
  updated: "GitHub repository access updated. Changes show below.",
  approval:
    "GitHub setup is waiting for an organization owner to approve the installation.",
  cancelled: "GitHub setup was cancelled.",
  failed: "GitHub setup couldn’t be verified. Try connecting again.",
  owner:
    "Ask the GitHub account owner or a GitHub organization owner to connect this installation.",
  conflict: "This GitHub installation is already linked to another workspace.",
} satisfies Record<Shown<SourcesSearch["github"]>, string>;

const SLACK = {
  cancelled: "Slack setup was cancelled.",
  failed: "Slack setup couldn’t be completed. Try connecting again.",
  conflict: "This Slack workspace is already linked to another workspace.",
} satisfies Record<Shown<SourcesSearch["slack"]>, string>;

const LINEAR = {
  connected: "Linear is connected. New issue activity will appear in the Log.",
  cancelled: "Linear setup was cancelled.",
  failed: "Linear setup couldn’t be verified. Try connecting again.",
  conflict: "This Linear workspace is already linked to another workspace.",
} satisfies Record<NonNullable<SourcesSearch["linear"]>, string>;

export function SetupCallbackNotice() {
  const { search, update } = useSourcesSearch();
  const message =
    (search.github && search.github !== "connected" && GITHUB[search.github]) ??
    (search.slack && search.slack !== "connected" && SLACK[search.slack]) ??
    (search.linear && LINEAR[search.linear]);
  return message ? (
    <div className="mb-3 flex items-center gap-3 rounded-md bg-alpha-4 px-3 py-2 text-ink text-label/4.5">
      <p className="grow" role="status">
        {message}
      </p>
      <IconButton
        aria-label="Dismiss setup message"
        glyph={closeGlyph}
        onClick={() =>
          update(
            { github: undefined, slack: undefined, linear: undefined },
            true
          )
        }
        size={14}
      />
    </div>
  ) : null;
}
