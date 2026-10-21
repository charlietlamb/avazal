import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient, unwrap } from "@/lib/auth-client";
import { fetchBillingAccount } from "@/settings/billing-api";
import { fetchSchedulingPreferences } from "@/settings/scheduling-api";
import { fetchSendingHealth } from "@/settings/sending-health-api";
import {
  fetchMailboxes,
  fetchOrganizationSettings,
  fetchSenderRules,
} from "@/settings/settings-api";

const ORGANIZATION_KEY = ["settings", "organization"] as const;

export const organizationSettingsQuery = queryOptions({
  queryKey: ORGANIZATION_KEY,
  queryFn: fetchOrganizationSettings,
  meta: INLINE_ERRORS,
});

const getFullOrganization = () =>
  unwrap(authClient.organization.getFullOrganization());

export type FullOrganization = NonNullable<
  Awaited<ReturnType<typeof getFullOrganization>>
>;

export type OrganizationMember = FullOrganization["members"][number];

export type OrganizationInvitation = FullOrganization["invitations"][number];

export const fullOrganizationQuery = queryOptions({
  queryKey: [...ORGANIZATION_KEY, "full"],
  queryFn: async ({ client }) => {
    await client.ensureQueryData(organizationSettingsQuery);
    return getFullOrganization();
  },
  meta: INLINE_ERRORS,
});

export const mailboxesQuery = queryOptions({
  queryKey: ["settings", "mailboxes"],
  queryFn: fetchMailboxes,
  meta: INLINE_ERRORS,
});

export const senderRulesQuery = queryOptions({
  queryKey: ["settings", "senders"],
  queryFn: fetchSenderRules,
  meta: INLINE_ERRORS,
});

export const sendingHealthQuery = queryOptions({
  queryKey: ["settings", "sending-health"],
  queryFn: fetchSendingHealth,
  meta: INLINE_ERRORS,
});

export const billingQuery = queryOptions({
  queryKey: ["settings", "billing"],
  queryFn: fetchBillingAccount,
  meta: INLINE_ERRORS,
});

export const schedulingPreferencesQuery = queryOptions({
  queryKey: ["settings", "scheduling"],
  queryFn: fetchSchedulingPreferences,
  meta: INLINE_ERRORS,
});
