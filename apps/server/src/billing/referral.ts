import type { PendingIdentity } from "@avazal/schema/access/requests";
import { normalizeEmail } from "./access-email";

export interface Referrer {
  readonly email: string;
  readonly id: string;
}

export const isCreditable = (
  requester: PendingIdentity,
  requestEmail: string,
  referrer: Referrer
) =>
  referrer.id !== requester.userId &&
  ![requester.email, requestEmail]
    .map(normalizeEmail)
    .includes(normalizeEmail(referrer.email));
