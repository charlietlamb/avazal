import { external } from "@avazal/fixtures/story";
import type { SeedCases } from "../seed-case";
import { KEY_ACCOUNT_THREADS } from "./mail/accounts-key";
import { MORE_ACCOUNT_THREADS } from "./mail/accounts-more";
import { DEV_NOTIFICATIONS } from "./mail/automated-dev";
import { OPS_NOTIFICATIONS } from "./mail/automated-ops";
import { CANDIDATE_THREADS } from "./mail/candidates";
import { INVESTOR_THREADS } from "./mail/investors";
import { MISC_THREADS } from "./mail/misc";
import { PARTNER_THREADS } from "./mail/partners";
import { REQUEST_THREADS } from "./mail/requests";
import { TEAM_THREADS } from "./mail/team";
import { VENDOR_THREADS } from "./mail/vendors";

export const DEMO_CASES: SeedCases = {
  threads: [
    ...REQUEST_THREADS,
    ...KEY_ACCOUNT_THREADS,
    ...MORE_ACCOUNT_THREADS,
    ...INVESTOR_THREADS,
    ...PARTNER_THREADS,
    ...VENDOR_THREADS,
    ...CANDIDATE_THREADS,
    ...TEAM_THREADS,
    ...MISC_THREADS,
    ...DEV_NOTIFICATIONS,
    ...OPS_NOTIFICATIONS,
  ],
  compose: [
    {
      to: [external.james],
      subject: "Investor update",
      body: "Hi James,\n\nQuick update ahead of the board: Shopify renewed for two years, the NVIDIA pilot dashboard is in beta with SCIM in review, and Figma is moving to committed credits.\n\nCharlie",
    },
  ],
};
