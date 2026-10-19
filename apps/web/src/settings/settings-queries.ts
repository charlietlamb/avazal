import { queryOptions } from "@tanstack/react-query";
import { authClient, unwrap } from "@/lib/auth-client";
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
  queryFn: getFullOrganization,
});

export const mailboxesQuery = queryOptions({
  queryKey: ["settings", "mailboxes"],
  queryFn: fetchMailboxes,
});

export const senderRulesQuery = queryOptions({
  queryKey: ["settings", "senders"],
  queryFn: fetchSenderRules,
});

export const sendingHealthQuery = queryOptions({
  queryKey: ["settings", "sending-health"],
  queryFn: fetchSendingHealth,
});
