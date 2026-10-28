import { ConnectedMailbox, SenderRule } from "@avazal/schema/mail-settings";
import {
  OrganizationSettings,
  RefreshedBrand,
} from "@avazal/schema/organization";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeOrganizationSettings =
  Schema.decodeUnknownSync(OrganizationSettings);
const decodeRefreshedBrand = Schema.decodeUnknownSync(RefreshedBrand);
const decodeMailboxes = Schema.decodeUnknownSync(
  Schema.Array(ConnectedMailbox)
);
const decodeSenders = Schema.decodeUnknownSync(Schema.Array(SenderRule));

export const fetchOrganizationSettings = async (signal?: AbortSignal) =>
  decodeOrganizationSettings(
    await (await request("/v1/org/settings", { signal })).json()
  );

export const putAutoJoin = async (enabled: boolean) =>
  decodeOrganizationSettings(
    await (
      await request("/v1/org/settings/auto-join", jsonBody("PUT", { enabled }))
    ).json()
  );

export const postBrandRefresh = async () =>
  decodeRefreshedBrand(
    await (await request("/v1/org/brand/refresh", { method: "POST" })).json()
  );

export const fetchMailboxes = async (signal?: AbortSignal) =>
  decodeMailboxes(
    await (await request("/v1/mail/mailboxes", { signal })).json()
  );

export const fetchSenderRules = async (signal?: AbortSignal) =>
  decodeSenders(await (await request("/v1/mail/senders", { signal })).json());

export const postReimport = async (mailboxId: string) => {
  await request(`/v1/mail/mailboxes/${mailboxId}/reimport`, {
    method: "POST",
  });
};
