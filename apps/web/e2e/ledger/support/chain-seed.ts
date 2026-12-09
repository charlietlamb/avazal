import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "chain:{$.id}",
  type: "linear.issue.created",
  subject: "linear:{$.id}",
  title: "{$.title}",
  actor: "webhook:user:{$.by}",
  data: "$",
};

export interface SeedChain {
  readonly actorImage?: string;
  readonly actorName?: string;
  readonly by: string;
  readonly id: string;
  readonly subject?: string;
  readonly title: string;
  readonly url?: string;
}

export const createChainSource = (
  page: Page,
  overrides: Partial<
    typeof MAPPING & { occurredAt: string; text: string; url: string }
  > = {}
) =>
  page.evaluate(
    async ({ mapping, secret }) => {
      const response = await fetch("/api/ledger/v1/sources.create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "E2E chains",
          kind: "webhook",
          mapping,
          secret,
        }),
      });
      return (await response.json()).id as string;
    },
    { mapping: { ...MAPPING, ...overrides }, secret: SECRET }
  );

const BATCH = 50;

const deliverBatch = async (
  sourceId: string,
  id: string,
  items: readonly object[]
) => {
  const body = JSON.stringify({ items });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(SECRET.replace("whsec_", ""), "base64")
  )
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  const response = await fetch(
    `${process.env.LEDGER_API_URL}/webhooks/in/${sourceId}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "webhook-id": id,
        "webhook-timestamp": timestamp,
        "webhook-signature": `v1,${signature}`,
      },
      body,
    }
  );
  expect(response.status).toBe(202);
};

export const deliverChains = async (
  sourceId: string,
  batch: string,
  items: readonly object[]
) => {
  for (let start = 0; start < items.length; start += BATCH) {
    await deliverBatch(
      sourceId,
      `msg_${batch}_${start}`,
      items.slice(start, start + BATCH)
    );
  }
};
