import {
  type Capability,
  DomainHealth,
} from "@avazal/schema/mail/sending/deliverability";
import { Schema } from "effect";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const ROOT = "/v1/mail/sending-health";

const zoneQuery = () =>
  new URLSearchParams({ timeZone: browserTimeZone() }).toString();

const domainAction = (domain: string, action: string, init: RequestInit) =>
  requestJson(
    DomainHealth,
    `${ROOT}/${encodeURIComponent(domain)}/${action}?${zoneQuery()}`,
    init
  );

export const fetchSendingHealth = (signal?: AbortSignal) =>
  requestJson(Schema.Array(DomainHealth), `${ROOT}?${zoneQuery()}`, {
    signal,
  });

export const recheckDomain = (domain: string) =>
  domainAction(domain, "check", { method: "POST" });

export const setWarmUp = ({
  domain,
  enabled,
}: {
  readonly domain: string;
  readonly enabled: boolean;
}) => domainAction(domain, "warm-up", jsonBody("POST", { enabled }));

export const setUpPostmaster = (domain: string) =>
  domainAction(domain, "postmaster", { method: "POST" });

export const requestPermission = async (
  capability: Capability,
  accountId?: string
) => {
  await request(
    `${ROOT}/permissions`,
    jsonBody("POST", {
      capability,
      ...(accountId === undefined ? {} : { accountId }),
    })
  );
};
