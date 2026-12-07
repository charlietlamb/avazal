import { createHmac } from "node:crypto";
import { expect, type Page, type Response, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const ROLE = /^(Owner|Admin|Member)$/;
const PROXY = "/api/ledger/v1/";
const SOURCE_DETAIL = /\/sources\/src_/;
const WEBHOOK_URL = /\/webhooks\/in\/src_/;
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  actor: "webhook:user:{$.by}",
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

const deliver = async (
  sourceId: string,
  sha: string,
  actorName = "E2E Deployer"
) => {
  const body = JSON.stringify({
    service: "api",
    items: [{ id: `deploy-${sha}`, sha, by: sha, actorName }],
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

const failedReads = (responses: readonly Response[]) =>
  responses.filter((response) => !response.ok()).map((r) => r.url());

test("live boards never show the Sample data badge", async ({ page }) => {
  await signInWithTestOrg(page);

  await page.goto("/settings/members");
  const members = header(page, "Members");
  await expect(members).toBeVisible({ timeout: LOADED });
  await expect(members.getByText("Sample data")).toHaveCount(0);
  await expect(page.getByText(ROLE).first()).toBeVisible();
  await expect(page.getByText("Priya")).toHaveCount(0);

  await page.goto("/chains");
  const chains = header(page, "Chains");
  await expect(chains).toBeVisible({ timeout: LOADED });
  await expect(chains.getByText("Sample data")).toHaveCount(0);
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
  expect(failedReads(responses)).toEqual([]);
});

test("sources read the ledger API and create a webhook source", async ({
  page,
}) => {
  const responses = proxiedResponses(page);
  await signInWithTestOrg(page);

  await page.goto("/sources");
  const sources = header(page, "Sources");
  await expect(sources).toBeVisible({ timeout: LOADED });
  await expect(sources.getByText("Sample data")).toHaveCount(0);

  await page.getByRole("button", { name: "Add source" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Search sources").pressSequentially("web");
  await dialog.getByRole("button", { name: "Webhook", exact: true }).click();
  await expect(page).toHaveURL(SOURCE_DETAIL, { timeout: LOADED });
  await page.getByRole("button", { name: "Done" }).click();

  const detail = header(page, "Webhook");
  await expect(detail).toBeVisible();
  await expect(detail.getByText("Sample data")).toHaveCount(0);
  await expect(page.getByText(WEBHOOK_URL).first()).toBeVisible();
  await expect(page.getByText("Waiting for the first delivery")).toBeVisible();

  await page.goto("/sources?view=grid");
  await expect(
    page.getByRole("heading", { level: 2, name: "Connected" })
  ).toBeVisible({ timeout: LOADED });
  await expect(
    page.getByRole("link", { name: "Webhook" }).first()
  ).toBeVisible();
  await expect(header(page, "Sources").getByText("Sample data")).toHaveCount(0);

  expect(failedReads(responses)).toEqual([]);
});

test("people lists who acted in ingested events, searches them and opens a person's accounts and activity", async ({
  page,
}) => {
  const responses = proxiedResponses(page);
  await signInWithTestOrg(page);
  await page.goto("/");
  const sidebar = page.getByRole("navigation", { name: "Dashboard" });
  await expect(sidebar.getByRole("link", { name: "People" })).toBeVisible({
    timeout: LOADED,
  });
  await expect(sidebar.getByRole("link", { name: "Workspace" })).toHaveCount(0);

  const sourceId = await createWebhookSource(page);
  const sha = `e2e${Date.now().toString(36)}`;
  const name = `Jim Bob ${sha}`;
  await deliver(sourceId, sha, name);

  const row = page.getByRole("link", { name });
  await expect(async () => {
    await page.goto("/people");
    await expect(row).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: LOADED });
  await expect(header(page, "People").getByText("Sample data")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Outside" })).toBeVisible();

  const search = page.getByPlaceholder("Search people");
  await search.pressSequentially(sha);
  await expect(page).toHaveURL(new RegExp(`q=${sha}`));
  await expect(row).toBeVisible();
  await search.fill(`${sha}-nobody`);
  await expect(row).toHaveCount(0);
  await search.fill(sha);

  await row.click();
  await expect(header(page, name)).toBeVisible();
  const accounts = page.getByRole("complementary");
  await expect(accounts.getByText("Webhook", { exact: true })).toBeVisible();
  await expect(accounts.getByText(name)).toBeVisible();
  await expect(page.getByText(`Deployed ${sha}`)).toBeVisible();

  expect(failedReads(responses)).toEqual([]);
});
