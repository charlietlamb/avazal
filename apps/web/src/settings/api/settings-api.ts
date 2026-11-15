import { ConnectedMailbox, SenderRule } from "@avazal/schema/mail/settings";
import {
  OrganizationSettings,
  RefreshedBrand,
} from "@avazal/schema/organization";
import type { Capability } from "@avazal/schema/providers/capability";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export const fetchOrganizationSettings = (signal?: AbortSignal) =>
  requestJson(OrganizationSettings, "/v1/org/settings", { signal });

export const putAutoJoin = (enabled: boolean) =>
  requestJson(
    OrganizationSettings,
    "/v1/org/settings/auto-join",
    jsonBody("PUT", { enabled })
  );

export const postBrandRefresh = () =>
  requestJson(RefreshedBrand, "/v1/org/brand/refresh", { method: "POST" });

export const fetchMailboxes = (signal?: AbortSignal) =>
  requestJson(Schema.Array(ConnectedMailbox), "/v1/mail/mailboxes", {
    signal,
  });

export const fetchSenderRules = (signal?: AbortSignal) =>
  requestJson(Schema.Array(SenderRule), "/v1/mail/senders", { signal });

export const postReimport = async (mailboxId: string) => {
  await request(`/v1/mail/mailboxes/${mailboxId}/reimport`, {
    method: "POST",
  });
};

export const requestPermission = async (
  capability: Capability,
  accountId?: string
) => {
  await request(
    "/v1/mail/permissions",
    jsonBody("POST", {
      capability,
      ...(accountId === undefined ? {} : { accountId }),
    })
  );
};
