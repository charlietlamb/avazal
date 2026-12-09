import { toast } from "@avazal/ui/components/toast/show-toast";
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

export const outcomeTitle = (provider: SetupProvider, outcome: string) =>
  TITLES[provider][outcome];

const SETUP_TOAST = "source-setup";

const VARIANTS: Readonly<Record<string, "success" | "info">> = {
  connected: "success",
  updated: "success",
  approval: "info",
  cancelled: "info",
};

const claimedSlack = (team: string) => ({
  title: `${team} is linked to a different Avazal workspace`,
  detail:
    "Disconnect it in that Avazal workspace, or pick another workspace on Slack’s screen.",
});

const toastOf = (
  provider: SetupProvider,
  outcome: string,
  team: string | undefined
) =>
  provider === "slack" && outcome === "conflict" && team !== undefined
    ? claimedSlack(team)
    : { title: TITLES[provider][outcome] };

export const showSetupToasts = (search: SourcesSearch) => {
  for (const provider of SETUP_PROVIDERS) {
    const outcome = search[provider];
    if (outcome !== undefined) {
      toast[VARIANTS[outcome] ?? "error"]({
        id: SETUP_TOAST,
        ...toastOf(provider, outcome, search.team),
      });
    }
  }
};
