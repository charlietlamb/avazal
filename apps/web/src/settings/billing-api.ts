import { BillingAccount } from "@avazal/schema/billing";
import { Schema } from "effect";
import { request } from "@/mail/mail-api";

const decodeBillingAccount = Schema.decodeUnknownSync(BillingAccount);

export const fetchBillingAccount = async (signal?: AbortSignal) =>
  decodeBillingAccount(await (await request("/v1/billing", { signal })).json());
