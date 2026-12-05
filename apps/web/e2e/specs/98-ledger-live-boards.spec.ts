import { createHmac } from "node:crypto";
import { expect, type Page, type Response, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const ROLE = /^(Owner|Admin|Member)$/;
const PROXY = "/api/ledger/v1/";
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

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const header = (page: Page, title: string) =>
  page
    .getByRole("heading", { level: 1, name: title, exact: true })
    .locator("..");

const proxiedResponses = (page: Page) => {
  const responses: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith(PROXY)) {
      responses.push(response);
    }
  });
  return responses;
};

const createWebhookSource = (page: Page) =>
  page.evaluate(
    async ({ mapping, secret }) => {
      const response = await fetch("/api/ledger/v1/sources.create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "E2E deploys",
          kind: "webhook",
          mapping,
          secret,
        }),
      });
      return (await response.json()).id as string;
    },
    { mapping: MAPPING, secret: SECRET }
  );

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
    `${process.env.LEDGER_API_ORIGIN}/webhooks/in/${sourceId}`,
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

test("live boards drop the Sample data badge and boards still on the mock keep it", async ({
  page,
}) => {
  await signInWithTestOrg(page);

  await page.goto("/settings/members");
  const members = header(page, "Members");
  await expect(members).toBeVisible({ timeout: LOADED });
  await expect(members.getByText("Sample data")).toHaveCount(0);
  await expect(page.getByText(ROLE).first()).toBeVisible();
  await expect(page.getByText("Priya")).toHaveCount(0);

  await page.goto("/chains");
  await expect(header(page, "Chains").getByText("Sample data")).toBeVisible({
    timeout: LOADED,
  });
});

test("the log reads the ledger, follows new events without a reload and pauses while searching", async ({
  page,
}) => {
  const responses = proxiedResponses(page);
  await signInWithTestOrg(page);
  await page.goto("/");

  const log = header(page, "Log");
  await expect(log).toBeVisible({ timeout: LOADED });
  await expect(log.getByText("Sample data")).toHaveCount(0);
  await expect(log.getByText("Live", { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder("Search events")).toBeVisible();
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Source" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Person" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  const sourceId = await createWebhookSource(page);
  const sha = `e2e${Date.now().toString(36)}`;
  await deliver(sourceId, sha);
  const row = page.getByText(`Deployed ${sha}`).first();
  await expect(row).toBeVisible({ timeout: LOADED });
  await row.click();
  await expect(
    page.getByRole("complementary", { name: "Event" })
  ).toBeVisible();

  await page.getByPlaceholder("Search events").pressSequentially(sha);
  await expect(log.getByText("Paused", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`q=${sha}`));
  await expect(row).toBeVisible();

  const reads = responses.filter((response) =>
    response.url().includes("/events.")
  );
  expect(reads.length).toBeGreaterThan(1);
  expect(
    responses.filter((response) => !response.ok()).map((r) => r.url())
  ).toEqual([]);
});
