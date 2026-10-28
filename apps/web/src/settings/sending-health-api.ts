import { type Capability, DomainHealth } from "@avazal/schema/deliverability";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeOverview = Schema.decodeUnknownSync(Schema.Array(DomainHealth));
const decodeDomain = Schema.decodeUnknownSync(DomainHealth);

const zoneQuery = () =>
  new URLSearchParams({ timeZone: browserTimeZone() }).toString();

export const fetchSendingHealth = async (signal?: AbortSignal) =>
  decodeOverview(
    await (
      await request(`/v1/mail/sending-health?${zoneQuery()}`, { signal })
    ).json()
  );

export const recheckDomain = async (domain: string) =>
  decodeDomain(
    await (
      await request(
        `/v1/mail/sending-health/${encodeURIComponent(domain)}/check?${zoneQuery()}`,
        { method: "POST" }
      )
    ).json()
  );

export const setWarmUp = async ({
  domain,
  enabled,
}: {
  readonly domain: string;
  readonly enabled: boolean;
}) =>
  decodeDomain(
    await (
      await request(
        `/v1/mail/sending-health/${encodeURIComponent(domain)}/warm-up?${zoneQuery()}`,
        jsonBody("POST", { enabled })
      )
    ).json()
  );

export const setUpPostmaster = async (domain: string) =>
  decodeDomain(
    await (
      await request(
        `/v1/mail/sending-health/${encodeURIComponent(domain)}/postmaster?${zoneQuery()}`,
        { method: "POST" }
      )
    ).json()
  );

export const requestPermission = async (
  capability: Capability,
  accountId?: string
) => {
  await request(
    "/v1/mail/sending-health/permissions",
    jsonBody("POST", {
      capability,
      ...(accountId === undefined ? {} : { accountId }),
    })
  );
};
