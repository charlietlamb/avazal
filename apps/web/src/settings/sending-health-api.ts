import { DomainHealth } from "@avazal/schema/deliverability";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Schema } from "effect";
import { request } from "@/mail/mail-api";

const decodeOverview = Schema.decodeUnknownSync(Schema.Array(DomainHealth));
const decodeDomain = Schema.decodeUnknownSync(DomainHealth);

const zoneQuery = () =>
  new URLSearchParams({ timeZone: browserTimeZone() }).toString();

export const fetchSendingHealth = async () =>
  decodeOverview(
    await (await request(`/v1/mail/sending-health?${zoneQuery()}`)).json()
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
