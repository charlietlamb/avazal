import { BillingAccount } from "@avazal/schema/billing";
import { requestJson } from "@/lib/network/api";

export const fetchBillingAccount = (signal?: AbortSignal) =>
  requestJson(BillingAccount, "/v1/billing", { signal });
