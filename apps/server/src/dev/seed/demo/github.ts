import { PULLS } from "@avazal/fixtures/story";

export const DEMO_INSTALLATION_ID = "42";
export const DEMO_REPOSITORY_ID = "77";

export const demoPullId = (number: number) => `${DEMO_REPOSITORY_ID}${number}`;
export const demoHeadSha = (number: number) => `${number}`.padStart(40, "a");
export const demoMergeSha = (number: number) => `${number}`.padStart(40, "c");

export const DEMO_BRANCHES = {
  invoiceV3: { ...PULLS.invoiceV3, branch: "invoice-layout-v3" },
  creditBalance: { ...PULLS.creditBalance, branch: "credit-balance-dashboard" },
  proration: { ...PULLS.proration, branch: "proration-midcycle" },
} as const;

export const DEMO_PRORATION_MERGED_MINUTES_AGO = 26 * 60;
