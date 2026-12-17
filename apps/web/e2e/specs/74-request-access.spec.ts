import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { stackQuery } from "../support";

const SHOTS = process.env.REQUEST_ACCESS_SHOTS;
const THEMES = ["dark", "light"] as const;
const STAMP = Date.now();
const PASSWORD = "correct-horse-battery-staple";
const SOURCE = "lst_ra03onboarding";
const FLIP_TIMEOUT_MS = 20_000;
const run = promisify(execFile);

test.describe.configure({ mode: "serial" });

const baseUrl = () => test.info().project.use.baseURL ?? "";

const signedOut = async (browser: Browser) => {
  const context = await browser.newContext({
    baseURL: baseUrl(),
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  return context.newPage();
};

const signUp = async (page: Page, label: string) => {
  const email = `${label}.${STAMP}+waitlist@acme.test`;
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(baseUrl()).origin },
    data: { email, password: PASSWORD, name: "Lena Waitlist" },
  });
  expect(signedUp.status()).toBe(200);
  return email;
};

const waitlisted = async (browser: Browser, label: string) => {
  const page = await signedOut(browser);
  return { email: await signUp(page, label), page };
};

const emailField = (page: Page) => page.getByLabel("Work email");
const submit = (page: Page) =>
  page.locator("form").getByRole("button", { name: "Request access" });

const requestOf = (email: string) =>
  stackQuery<{
    id: string;
    email: string;
    status: string;
    referrer_user_id: string | null;
    source_object_id: string | null;
  }>(
    "SELECT id, email, status, referrer_user_id, source_object_id FROM access_requests WHERE email = $1",
    [email]
  );

const approve = (id: string) =>
  run(
    "bun",
    ["run", "--cwd", "apps/server", "billing:grant-access", "--approve", id],
    {
      cwd: new URL("../../../..", import.meta.url).pathname,
      env: process.env,
    }
  );

test("E-13 RA-06: a waitlisted user requests access, and approval flips the page to the app on the next focus", async ({
  browser,
}) => {
  const { email, page } = await waitlisted(browser, "ra-06");
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Request access" })
  ).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await submit(page).click();
  await expect(
    page.getByRole("heading", { name: "Request sent" })
  ).toBeVisible();
  await expect(page.getByText(`We'll email ${email}`)).toBeVisible();
  const [request] = await requestOf(email);
  expect(request?.status).toBe("pending");
  await approve(request?.id ?? "");
  const workspace = page
    .getByRole("navigation", { name: "Apps" })
    .or(page.getByRole("heading", { name: "Connect your Slack" }));
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(workspace).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: FLIP_TIMEOUT_MS });
  await expect(page).toHaveURL((url) => url.pathname === "/w/chat");
  await expect(page.getByRole("heading", { name: "Request sent" })).toHaveCount(
    0
  );
  expect(
    await page.evaluate(
      () => performance.getEntriesByType("navigation")[0]?.toJSON().type
    )
  ).toBe("reload");
  await page.context().close();
});

test("RA-03: ?via and ?from survive sign-in and are stored on the request", async ({
  browser,
}) => {
  const referrer = await waitlisted(browser, "ra-03-referrer");
  const [referrerUser] = await stackQuery<{ id: string }>(
    'SELECT id FROM "user" WHERE email = $1',
    [referrer.email]
  );
  await referrer.page.context().close();
  const page = await signedOut(browser);
  await page.goto(`/w?via=${referrerUser?.id}&from=${SOURCE}`);
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible();
  const email = await signUp(page, "ra-03");
  await page.reload();
  await submit(page).click();
  await expect(
    page.getByRole("heading", { name: "Request sent" })
  ).toBeVisible();
  const [request] = await requestOf(email);
  expect(request?.referrer_user_id).toBe(referrerUser?.id ?? "");
  expect(request?.source_object_id).toBe(SOURCE);
  await page.context().close();
});

test("a second request with a different email updates the same request", async ({
  browser,
}) => {
  const { email, page } = await waitlisted(browser, "ra-01");
  const other = `lena.${STAMP}@mintlify.test`;
  await page.goto("/w");
  await submit(page).click();
  await page.getByRole("button", { name: "Use a different email" }).click();
  await expect(emailField(page)).toHaveValue("");
  await submit(page).click();
  await expect(page.getByText("Enter an email address")).toBeVisible();
  await emailField(page).fill(other);
  await submit(page).click();
  await expect(page.getByText(`We'll email ${other}`)).toBeVisible();
  expect(await requestOf(email)).toHaveLength(0);
  expect(await requestOf(other)).toHaveLength(1);
  await page.context().close();
});

for (const theme of THEMES) {
  test(`screenshot: ${theme}`, async ({ browser }) => {
    test.skip(SHOTS === undefined, "set REQUEST_ACCESS_SHOTS=<dir> to capture");
    const { email, page } = await waitlisted(browser, `shot-${theme}`);
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    const shot = (state: string) =>
      page.screenshot({
        path: `${SHOTS}/request-access-${state}-${theme}.png`,
      });
    await page.goto("/w");
    await expect(emailField(page)).toHaveValue(email);
    await shot("filled");
    await emailField(page).fill("");
    await emailField(page).blur();
    await shot("empty");
    await emailField(page).fill(email);
    await submit(page).click();
    await expect(
      page.getByRole("heading", { name: "Request sent" })
    ).toBeVisible();
    await shot("sent");
    await stackQuery(
      "UPDATE access_requests SET created_at = now() - interval '2 days' WHERE email = $1",
      [email]
    );
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Not quite yet" })
    ).toBeVisible();
    await shot("not-yet");
    await page.context().close();
  });
}
