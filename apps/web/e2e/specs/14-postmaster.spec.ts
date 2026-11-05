import { expect, type Page, test } from "@playwright/test";
import { gmailControl, toasts } from "../support";

const DOMAIN = "postmaster.example";
const atMailHome = (url: URL) => url.pathname === "/";
const HEALTH_URL = /\/settings\/sending-health$/;
const HEALTH_PATH = /\/settings\/sending-health(\?|$)/;
const DAY_MS = 86_400_000;

test.describe.configure({ mode: "serial" });

let page: Page;

const isoDaysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

const postmasterGroup = () => page.getByRole("region", { name: DOMAIN });

const postmasterCard = () =>
  postmasterGroup().getByRole("region", { name: "Postmaster setup" });

const postmasterItem = () =>
  postmasterGroup().locator("[data-health-item=postmaster]");

const giveAccess = async () => {
  const returned = page.waitForEvent("framenavigated", {
    predicate: (frame) =>
      frame === page.mainFrame() && HEALTH_PATH.test(frame.url()),
  });
  await postmasterCard().getByRole("button", { name: "Give access" }).click();
  await returned;
  await page.waitForURL(HEALTH_URL);
};

test.beforeAll(async ({ browser }) => {
  const baseURL = test.info().project.use.baseURL;
  const origin = new URL(baseURL ?? "").origin;
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 1000 },
  });
  page = await context.newPage();
  const stamp = Date.now();
  await gmailControl("/sign-in-as", { email: `pat.${stamp}@${DOMAIN}` });
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `pat.${stamp}@avazal.test`,
      password: "correct-horse-battery-staple",
      name: "Pat Postmaster",
    },
  });
  expect(signedUp.status()).toBe(200);
  const link = await page.request.post("/api/auth/oauth2/link", {
    headers: { origin },
    data: { providerId: "gmail", callbackURL: `${origin}/` },
  });
  const { url } = (await link.json()) as { url: string };
  await page.goto(url);
  await page.waitForURL(atMailHome);
});

test.afterAll(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("Sending health offers Postmaster access for a connected Gmail domain", async () => {
  await page.goto("/settings/sending-health");
  await expect(postmasterCard()).toContainText(
    "See how Gmail treats your mail"
  );
  await expect(postmasterItem()).toHaveCount(0);
});

test("A refused grant says mail keeps working", async () => {
  await gmailControl("/refuse-consent", {});
  await giveAccess();
  await expect(toasts(page).first()).toContainText(
    "Postmaster access wasn't granted"
  );
  await expect(postmasterCard()).toContainText(
    "See how Gmail treats your mail"
  );
});

test("Picking another Google account changes nothing", async () => {
  await gmailControl("/consent-as", { email: "intruder@other.example" });
  await giveAccess();
  await expect(
    toasts(page).filter({ hasText: "That's a different Google account" })
  ).toBeVisible();
  await expect(postmasterCard()).toContainText(
    "See how Gmail treats your mail"
  );
});

test("Granting access, then setting up, shows the TXT record and loads Gmail's data", async () => {
  await giveAccess();
  await expect(postmasterCard()).toContainText(
    "Add this domain to Postmaster Tools"
  );
  await postmasterCard()
    .getByRole("button", { name: "Set up Postmaster" })
    .click();
  await expect(postmasterCard()).toContainText("Waiting for Google to verify");
  await expect(
    page.getByText(`google-site-verification=fake-${DOMAIN}`)
  ).toBeVisible();

  await gmailControl("/postmaster/publish", { domain: DOMAIN });
  await gmailControl("/postmaster/stats", {
    domain: DOMAIN,
    days: [
      { date: isoDaysAgo(2), spamRate: 0.0004, spf: 1, dkim: 1, dmarc: 1 },
      { date: isoDaysAgo(1), spamRate: 0.0006, spf: 1, dkim: 1, dmarc: 1 },
    ],
  });
  await gmailControl("/postmaster/compliance", {
    domain: DOMAIN,
    compliance: { status: "COMPLIANT" },
  });
  await postmasterCard().getByRole("button", { name: "Check now" }).click();
  await expect(postmasterCard()).toHaveCount(0);
  await expect(postmasterItem()).toContainText(
    "Spam rate 0.05% over the last 2 days."
  );
  await expect(
    page.getByText(
      "spam rate 0.05% · SPF 100% · DKIM 100% · DMARC 100% · delivery errors 0 · compliance: compliant"
    )
  ).toBeVisible();
});
