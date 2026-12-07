import type { Page } from "@playwright/test";
import { signInWithTestOrg } from "../../support";
import { createChainSource, deliverChains } from "./chain-seed";
import { openLedger } from "./ledger-page";

const MERGE_DELAY_MS = 800;
const LIVE = Boolean(process.env.VITE_LEDGER_API_URL);
const SLACK_IMAGE = "/demo/avatars/ben.svg";

export interface MergePair {
  readonly github: string;
  readonly githubEvent: string;
  readonly slack: string;
  readonly slackEvent: string;
  readonly slackImage: string;
}

const MOCK_PAIR: MergePair = {
  github: "ogrant",
  githubEvent: "Tidy webhook retries",
  slack: "Owen Grant",
  slackEvent: "retries are flaky again",
  slackImage: SLACK_IMAGE,
};

const livePair = (run: string): MergePair => ({
  github: `og${run}`,
  githubEvent: `Tidy retries ${run}`,
  slack: `Owen ${run}`,
  slackEvent: `Slack retries ${run}`,
  slackImage: SLACK_IMAGE,
});

const openLivePair = async (page: Page, pair: MergePair, run: string) => {
  await signInWithTestOrg(page);
  await page.route("**/people.merge", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, MERGE_DELAY_MS));
    await route.continue();
  });
  const source = await createChainSource(page, { actor: "{$.by}" });
  await deliverChains(source, run, [
    {
      id: `GH-${run}`,
      title: pair.githubEvent,
      by: `github:user:${pair.github}`,
    },
    {
      id: `SL-${run}`,
      title: pair.slackEvent,
      by: `slack:user:T${run}:U${run}`,
      actorName: pair.slack,
      actorImage: pair.slackImage,
    },
  ]);
};

export const openMergePair = async (page: Page): Promise<MergePair> => {
  if (!LIVE) {
    await openLedger(page, "/people", {
      bulk: false,
      delay: { "people.merge": MERGE_DELAY_MS },
    });
    return MOCK_PAIR;
  }
  const run = Date.now().toString(36);
  const pair = livePair(run);
  await openLivePair(page, pair, run);
  await page.goto("/people");
  return pair;
};
