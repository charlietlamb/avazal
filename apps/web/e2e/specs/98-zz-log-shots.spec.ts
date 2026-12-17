import { createHmac } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  data: "$",
};

test.skip(!process.env.VITE_LEDGER_API_URL, "live only");
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(240_000);

const deliver = async (sourceId: string, sha: string) => {
  const body = JSON.stringify({
    service: "api",
    items: [{ id: `deploy-${sha}`, sha }],
  });
  const id = `msg_${sha}`;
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

const seed = async (page: Page) => {
  await signInWithTestOrg(page);
  await page.goto("/log");
  await expect(
    page.getByRole("heading", { name: "Log", exact: true })
  ).toBeVisible({ timeout: 60_000 });
  const sourceId = await page.evaluate(
    async ({ mapping, secret }) => {
      const response = await fetch("/api/ledger/v1/sources.create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Deploys",
          kind: "webhook",
          mapping,
          secret,
        }),
      });
      return (await response.json()).id as string;
    },
    { mapping: MAPPING, secret: SECRET }
  );
  const shas = [
    "a3f9c21",
    "b81d7e4",
    "c42e9f0",
    "d19a3b6",
    "e77c5d2",
    "f05b8a1",
  ];
  for (const sha of shas) {
    await deliver(sourceId, sha);
  }
  await expect(page.getByText("Deployed f05b8a1")).toBeVisible({
    timeout: 60_000,
  });
};

const variants = [
  {
    name: "desktop-light",
    scheme: "light",
    size: { width: 1440, height: 900 },
  },
  { name: "desktop-dark", scheme: "dark", size: { width: 1440, height: 900 } },
  { name: "mobile-dark", scheme: "dark", size: { width: 390, height: 844 } },
] as const;

test("live log screenshots", async ({ browser }) => {
  const context = await browser.newContext({
    colorScheme: "dark",
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  await seed(page);
  const state = await context.storageState();
  await context.close();
  for (const variant of variants) {
    const ctx = await browser.newContext({
      storageState: state,
      colorScheme: variant.scheme,
      viewport: variant.size,
    });
    const shot = await ctx.newPage();
    await shot.goto("/log");
    await expect(shot.getByText("Deployed f05b8a1")).toBeVisible({
      timeout: 60_000,
    });
    await shot.getByText("Deployed d19a3b6").click();
    await shot.waitForTimeout(800);
    await shot.screenshot({ path: `/tmp/verify/83-log-${variant.name}.png` });
    await ctx.close();
  }
});
