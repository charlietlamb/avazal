import { DomainHealth } from "@avazal/schema/deliverability";
import { Schema } from "effect";
import { request } from "@/mail/mail-api";

const decodeOverview = Schema.decodeUnknownSync(Schema.Array(DomainHealth));
const decodeDomain = Schema.decodeUnknownSync(DomainHealth);

export const fetchSendingHealth = async () =>
  decodeOverview(await (await request("/v1/mail/sending-health")).json());

export const recheckDomain = async (domain: string) =>
  decodeDomain(
    await (
      await request(
        `/v1/mail/sending-health/${encodeURIComponent(domain)}/check`,
        { method: "POST" }
      )
    ).json()
  );
