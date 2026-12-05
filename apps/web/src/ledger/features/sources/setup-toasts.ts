import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { showSuccessToast } from "@avazal/ui/components/toast/show-success-toast";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";

type SetupProvider = "github" | "slack" | "linear";

export const SETUP_PROVIDERS: readonly SetupProvider[] = [
  "github",
  "slack",
  "linear",
];

const OUTCOMES = {
  github: {
    connected: "GitHub connected",
    updated: "GitHub repository access updated",
    approval: "Waiting for a GitHub organization owner to approve",
    cancelled: "GitHub setup was cancelled",
    failed: "Couldn’t verify GitHub setup",
    owner: "Only the GitHub account or organization owner can connect it",
    conflict: "This GitHub installation is linked to another workspace",
  },
  slack: {
    connected: "Slack connected",
    cancelled: "Slack setup was cancelled",
    failed: "Couldn’t finish Slack setup",
    conflict: "This Slack workspace is linked to another workspace",
  },
  linear: {
    connected: "Linear connected",
    cancelled: "Linear setup was cancelled",
    failed: "Couldn’t verify Linear setup",
    conflict: "This Linear workspace is linked to another workspace",
  },
} satisfies {
  readonly [P in SetupProvider]: Record<NonNullable<SourcesSearch[P]>, string>;
};

const TITLES: Readonly<
  Record<SetupProvider, Readonly<Record<string, string>>>
> = OUTCOMES;

const SETUP_TOAST = "source-setup";

const SUCCESSES: ReadonlySet<string> = new Set(["connected", "updated"]);

export const showSetupToasts = (search: SourcesSearch) => {
  for (const provider of SETUP_PROVIDERS) {
    const outcome = search[provider];
    if (outcome !== undefined) {
      const toast = { id: SETUP_TOAST, title: TITLES[provider][outcome] };
      if (SUCCESSES.has(outcome)) {
        showSuccessToast(toast);
      } else {
        showFailureToast(toast);
      }
    }
  }
};

export const showGitHubStatusFailure = (retry: () => void) =>
  showFailureToast({
    action: { label: "Retry", run: retry },
    id: "github-status",
    title: "Couldn’t check GitHub",
  });
