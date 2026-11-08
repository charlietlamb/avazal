import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import type { SendingMailbox } from "@avazal/mail/repositories/accounts/mail-accounts";
import {
  type DomainHealth,
  type HealthItem,
  hasCapability,
  type PostmasterSetup,
  type RampProgress,
  type SuppressedRecipient,
} from "@avazal/schema/mail/sending/deliverability";
import type { SendingDomain } from "../dns/records";
import { postmasterItem, postmasterSetup } from "../postmaster";
import {
  type DeliveryHistory,
  deliveryItems,
  lastPolicyRejection,
} from "./delivery-health";
import { isManagedByGoogle } from "./domain-checks";
import { summarise } from "./health";

export interface Pacing {
  readonly ramps: readonly RampProgress[];
  readonly suppressed: readonly SuppressedRecipient[];
}

interface PostmasterView {
  readonly item: HealthItem;
  readonly setup: PostmasterSetup;
}

export const postmasterMailbox = (
  on: readonly SendingMailbox[],
  storedAccountId: string | undefined,
  viewer?: string
) => {
  const preferred = viewer
    ? on.filter((mailbox) => mailbox.userId === viewer)
    : on;
  const pool = preferred.length > 0 ? preferred : on;
  return (
    pool.find((mailbox) => mailbox.id === storedAccountId) ??
    pool.find((mailbox) => hasCapability(mailbox.scope, "postmaster")) ??
    pool[0]
  );
};

export const postmasterView = (
  sending: SendingDomain,
  on: readonly SendingMailbox[],
  viewer?: string
): PostmasterView | undefined => {
  if (isManagedByGoogle(sending.domain)) {
    return;
  }
  const mailbox = postmasterMailbox(
    on.filter((candidate) => candidate.provider === GMAIL_PROVIDER_ID),
    sending.postmaster?.accountId,
    viewer
  );
  if (mailbox === undefined) {
    return;
  }
  const context = {
    capable: hasCapability(mailbox.scope, "postmaster"),
    domain: sending.domain,
    email: mailbox.email,
    record: sending.postmaster,
  };
  return {
    item: postmasterItem(context),
    setup: postmasterSetup({ ...context, accountId: mailbox.id }),
  };
};

export const toHealth = (
  sending: SendingDomain,
  history: DeliveryHistory,
  pacing: Pacing,
  postmaster: PostmasterView | undefined
): DomainHealth => {
  const items = [
    ...sending.checks,
    ...deliveryItems(history),
    ...(postmaster ? [postmaster.item] : []),
  ];
  const lastPolicyRejectionAt = lastPolicyRejection(history.failures);
  return {
    domain: sending.domain,
    state: summarise(items).state,
    items,
    ramps: sending.warmUp ? pacing.ramps : [],
    warmUp: sending.warmUp,
    suppressed: pacing.suppressed,
    checkedAt: sending.checkedAt,
    ...(lastPolicyRejectionAt === undefined ? {} : { lastPolicyRejectionAt }),
    ...(postmaster ? { postmaster: postmaster.setup } : {}),
  };
};
