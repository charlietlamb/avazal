import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { fetchAiSettings } from "@/mail/api/drafts-api";
import { fetchAgentIdentities } from "@/settings/api/agent-identities-api";
import { fetchAgentKeys } from "@/settings/api/agent-keys-api";
import { fetchBillingAccount } from "@/settings/api/billing-api";
import { fetchSchedulingPreferences } from "@/settings/api/scheduling-api";
import { fetchSendingHealth } from "@/settings/api/sending-health-api";
import {
  fetchMailboxes,
  fetchOrganizationSettings,
  fetchSenderRules,
} from "@/settings/api/settings-api";

const ORGANIZATION_KEY = ["settings", "organization"] as const;

export const organizationSettingsQuery = queryOptions({
  queryKey: ORGANIZATION_KEY,
  queryFn: ({ signal }) => fetchOrganizationSettings(signal),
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
  queryFn: ({ signal }) => fetchMailboxes(signal),
  meta: INLINE_ERRORS,
});

export const senderRulesQuery = queryOptions({
  queryKey: ["settings", "senders"],
  queryFn: ({ signal }) => fetchSenderRules(signal),
  meta: INLINE_ERRORS,
});

export const sendingHealthQuery = queryOptions({
  queryKey: ["settings", "sending-health"],
  queryFn: ({ signal }) => fetchSendingHealth(signal),
  meta: INLINE_ERRORS,
});

export const billingQuery = queryOptions({
  queryKey: ["settings", "billing"],
  queryFn: ({ signal }) => fetchBillingAccount(signal),
  meta: INLINE_ERRORS,
});

export const schedulingPreferencesQuery = queryOptions({
  queryKey: ["settings", "scheduling"],
  queryFn: ({ signal }) => fetchSchedulingPreferences(signal),
  meta: INLINE_ERRORS,
});

export const aiSettingsQuery = queryOptions({
  queryKey: ["settings", "ai"],
  queryFn: ({ signal }) => fetchAiSettings(signal),
  meta: INLINE_ERRORS,
});

export const agentIdentitiesQuery = queryOptions({
  queryKey: ["settings", "agent-identities"],
  queryFn: ({ signal }) => fetchAgentIdentities(signal),
  meta: INLINE_ERRORS,
});

export const agentKeysQuery = queryOptions({
  queryKey: ["settings", "agent-keys"],
  queryFn: ({ signal }) => fetchAgentKeys(signal),
  meta: INLINE_ERRORS,
});
