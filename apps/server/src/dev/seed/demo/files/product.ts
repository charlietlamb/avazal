import { auditLogPrd } from "./prds/audit-log";
import { bulkExportPrd } from "./prds/bulk-export";
import { dataResidencyPrd } from "./prds/data-residency";
import { hybridPricingPrd } from "./prds/hybrid-pricing";
import { spendAlertsPrd } from "./prds/spend-alerts";
import { ssoScimPrd } from "./prds/sso-scim";
import type { DemoFolder } from "./types";

export const productFolder: DemoFolder = {
  name: "Product",
  files: [
    ssoScimPrd,
    auditLogPrd,
    dataResidencyPrd,
    bulkExportPrd,
    spendAlertsPrd,
    hybridPricingPrd,
  ],
};
