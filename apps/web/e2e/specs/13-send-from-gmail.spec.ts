import { expect, type Page, test } from "@playwright/test";
import { gmailControl, outboxRows, toasts } from "../support";

const COMPOSE_BUTTON = /^Compose/;

interface FakeSent {
  readonly raw: string;
  readonly subject: string;
}

const INBOX_URL = /\/inbox/;
const RETRYING = /^Gmail is busy\. Retrying in \d+s$/;

test.describe.configure({ mode: "serial" });

let page: Page;

test.beforeAll(async ({ browser }) => {
  const baseURL = test.info().project.use.baseURL;
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 1000 },
  });
  page = await context.newPage();
  await connectGmail(page, new URL(baseURL ?? "").origin);
});

test.afterAll(async () => {
  await page.context().close();
});

const headerLines = (raw: string) =>
  (raw.split("\r\n\r\n")[0] ?? "").split("\r\n");

const sentRaw = async (subject: string) =>
  ((await gmailControl("/sent")) as readonly FakeSent[])
    .filter((message) => message.subject === subject)
    .map(({ raw }) => raw);

const connectGmail = async (page: Page, origin: string) => {
  await gmailControl("/aliases", [
    {
      sendAsEmail: "sales@northwind.example",
      displayName: "Northwind Sales",
      signature: "<div>Northwind Sales desk</div>",
      verificationStatus: "accepted",
    },
  ]);
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `olive.${Date.now()}@northwind.example`,
      password: "correct-horse-battery-staple",
      name: "Olive Owner",
    },
  });
  expect(signedUp.status()).toBe(200);
  const link = await page.request.post("/api/auth/oauth2/link", {
    headers: { origin },
    data: { providerId: "gmail", callbackURL: `${origin}/inbox` },
  });
  const { url } = (await link.json()) as { url: string };
  await page.goto(url);
  await page.waitForURL(INBOX_URL);
};

const compose = async (page: Page, subject: string) => {
  await page.goto("/inbox");
  await expect(page.getByText("You're all caught up")).toBeVisible();
  await page.getByRole("button", { name: COMPOSE_BUTTON }).click();
  const to = page.getByLabel("To", { exact: true });
  await to.fill("maya@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("Numbers attached.");
};

test("a send while Gmail is rate limited before any alias lookup is never silent", async () => {
  const subject = `Cold limit ${Date.now()}`;
  await gmailControl("/rate-limit", { seconds: 8 });
  await compose(page, subject);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await toasts(page).count()) > 0 ||
        (await outboxRows(subject)).length > 0,
      { timeout: 10_000 }
    )
    .toBe(true);
  await gmailControl("/rate-limit", { seconds: 0 });
});

test("the From picker sends from the chosen Gmail alias with its signature", async () => {
  const subject = `Q3 numbers ${Date.now()}`;
  await compose(page, subject);
  const from = page.getByRole("combobox", { name: "Send from" });
  await expect(from.locator("[data-slot=select-value]")).toHaveText(
    "olive@northwind.example"
  );
  await from.click();
  await page
    .getByRole("option", { name: "Northwind Sales <sales@northwind.example>" })
    .click();
  await expect(from.locator("[data-slot=select-value]")).toHaveText(
    "Northwind Sales <sales@northwind.example>"
  );
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(toasts(page).filter({ hasText: "Sent to maya" })).toBeVisible({
    timeout: 30_000,
  });
  const [raw] = await sentRaw(subject);
  expect(
    headerLines(raw ?? "").filter((line) =>
      ["From:", "To:", "Subject:"].some((name) => line.startsWith(name))
    )
  ).toEqual([
    "From: Northwind Sales <sales@northwind.example>",
    "To: maya@avazal.com",
    `Subject: ${subject}`,
  ]);
  expect(raw?.split("\r\n\r\n").slice(1).join("\r\n\r\n")).toBe(
    ["Numbers attached.", "", "-- ", "Northwind Sales desk"].join("\r\n")
  );
  expect(
    (await outboxRows(subject)).map(({ status, attempts, from: sender }) => ({
      status,
      attempts,
      from: sender,
    }))
  ).toEqual([{ status: "sent", attempts: 1, from: "sales@northwind.example" }]);
});

test("a rate-limited send shows one retrying toast, then goes out once", async () => {
  const subject = `Rate limited ${Date.now()}`;
  await compose(page, subject);
  await gmailControl("/rate-limit", { seconds: 12 });
  await page.getByRole("button", { name: "Send", exact: true }).click();

  const retrying = toasts(page).filter({ hasText: RETRYING });
  await expect(retrying).toBeVisible({ timeout: 20_000 });
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page).filter({ hasText: "Sent to maya" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(toasts(page)).toHaveCount(1);
  expect(await sentRaw(subject)).toHaveLength(1);
  expect(
    (await outboxRows(subject)).map(({ status, attempts, lastError }) => ({
      status,
      attempts,
      lastError,
    }))
  ).toEqual([{ status: "sent", attempts: 2, lastError: null }]);
});
