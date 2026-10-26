import { expect, test } from "@playwright/test";
import {
  type BrowserSignIn,
  type Desktop,
  launchDesktop,
  signInDesktop,
} from "../desktop";

const HOUR_MS = 3_600_000;
const SYNC_TIMEOUT_MS = 45_000;
const STAMP = Date.now();
const GMAIL = `rae.${STAMP}@northwind.example`;
const FIRST_THREAD = `Desktop welcome ${STAMP}`;
const RETURN_URL = /\/desktop\/return\?next=/;
const WAITING = "Finish signing in in your browser, then come back here.";

const gmailControl = (path: string, body: unknown) =>
  fetch(`${process.env.E2E_GMAIL_CONTROL_URL}${path}`, {
    method: "POST",
    body: JSON.stringify(body),
  });

const asFreshUser: BrowserSignIn = async (page, origin) => {
  const signedUp = await page.request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { origin },
    data: {
      email: `rae.${STAMP}@avazal.test`,
      password: "correct-horse-battery-staple",
      name: "Rae Desktop",
    },
  });
  expect(signedUp.status()).toBe(200);
};

let desktop: Desktop;

test.beforeEach(async () => {
  desktop = await launchDesktop();
});

test.afterEach(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await desktop.app.close();
});

test("a failed sign-in callback is reported in the window, not only as a notification", async () => {
  const { window, nextExternalUrl, openDeepLink } = desktop;
  await expect(window.getByText(WAITING)).toBeHidden();
  await window.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(window.getByText(WAITING)).toBeVisible();
  await nextExternalUrl();
  const token = Buffer.from(
    JSON.stringify({ identifier: "expired", state: "unknown" })
  ).toString("base64url");
  await openDeepLink(`com.avazal.desktop://auth/callback#token=${token}`);
  await expect(
    window
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Couldn't sign you in with Google" })
  ).toBeVisible();
  await expect(window.getByText(WAITING)).toBeHidden();
  await expect(
    window.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();
});

test("a fresh account signs in, connects Gmail through the browser and sees its first thread", async ({
  browser,
}) => {
  await gmailControl("/deliver", {
    subject: FIRST_THREAD,
    from: "Maya Chen <maya@harborlight.example>",
    text: "Could you send over the signed order form by Friday?",
    labelIds: ["INBOX", "UNREAD"],
    internalDate: Date.now() - HOUR_MS,
  });
  await signInDesktop(desktop, browser, asFreshUser);
  const { window, nextExternalUrl, openDeepLink } = desktop;
  await expect(window).toHaveURL(
    (url) => url.protocol === "app:" && url.pathname === "/"
  );
  const connect = window.getByRole("button", { name: "Connect Gmail" });
  await expect(connect).toHaveCount(1);

  await gmailControl("/sign-in-as", { email: GMAIL });
  await connect.click();
  const linkUrl = await nextExternalUrl();
  expect(linkUrl).toContain("/api/auth/desktop/link?ticket=");
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(linkUrl, { waitUntil: "commit" });
  await page.waitForURL(RETURN_URL, { waitUntil: "commit" });
  const next = new URL(page.url()).searchParams.get("next") ?? "";
  await context.close();
  await openDeepLink(
    `com.avazal.desktop://open?path=${encodeURIComponent(next)}`
  );

  await expect(async () => {
    await window.reload();
    await expect(
      window.locator("[data-thread]").filter({ hasText: FIRST_THREAD })
    ).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await expect(
    window.getByRole("button", { name: "Connect Gmail" })
  ).toHaveCount(0);
});
