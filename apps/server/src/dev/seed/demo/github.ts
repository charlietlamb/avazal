import { PULLS, type PullKey } from "@avazal/fixtures/story";

export const DEMO_INSTALLATION_ID = "42";
export const DEMO_REPOSITORY_ID = "77";

export const demoPullId = (number: number) => `${DEMO_REPOSITORY_ID}${number}`;
export const demoHeadSha = (number: number) => `${number}`.padStart(40, "a");
export const demoMergeSha = (number: number) => `${number}`.padStart(40, "c");

const BRANCH_NAMES: Record<PullKey, string> = {
  proration: "proration-midcycle",
  invoiceV3: "invoice-layout-v3",
  creditBalance: "credit-balance-dashboard",
  scim: "scim-provisioning",
  residency: "eu-data-residency",
  bulkExport: "async-bulk-export",
  auditLog: "audit-log-api",
};

export interface DemoBranch {
  readonly branch: string;
  readonly number: number;
  readonly title: string;
}

export const DEMO_BRANCHES = Object.fromEntries(
  (Object.keys(PULLS) as PullKey[]).map((key) => [
    key,
    { ...PULLS[key], branch: BRANCH_NAMES[key] },
  ])
) as Record<PullKey, DemoBranch>;

export const DEMO_MERGED_MINUTES_AGO: Partial<Record<PullKey, number>> = {
  proration: 26 * 60,
};
