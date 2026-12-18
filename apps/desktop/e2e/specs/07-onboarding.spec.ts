import { expect, test } from "@playwright/test";
import { useFakeGoogleSignIn } from "../../../web/e2e/google-sign-in";
import { expectHydrated } from "../../../web/e2e/hydration";
import { gmailControl } from "../../../web/e2e/support";
import {
  type BrowserSignIn,
  type Desktop,
  deepLink,
  launchDesktop,
  signInDesktop,
} from "../desktop";

const WAITING = "Finish signing in in your browser, then come back here.";
const SLACK_SETUP = "Connect your Slack";

const asFreshUser: BrowserSignIn = async (page, origin) => {
  await useFakeGoogleSignIn(
    page,
    `desktop.${Date.now()}+waitlist@onboarding.test`
  );
  await page.goto(`${origin}/w/chat`);
  const google = page.getByRole("button", { name: "Continue with Google" });
  await expectHydrated(google, 60_000);
  await google.click();
  await expect(page.getByRole("heading", { name: SLACK_SETUP })).toBeVisible({
    timeout: 30_000,
  });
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
  await openDeepLink(deepLink(`auth/callback#token=${token}`));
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

test("a fresh Google identity hands off to desktop Slack setup without connecting Gmail", async ({
  browser,
}) => {
  test.skip(
    !process.env.E2E_SLACK_CONTROL_URL,
    "needs the Slack fake (E2E_SLACK_PORT)"
  );
  const { window } = desktop;
  const setup = window.getByRole("heading", { name: SLACK_SETUP });
  await signInDesktop(desktop, browser, asFreshUser, setup);
  await expect(
    window.getByRole("button", { name: "Continue with Slack" })
  ).toBeVisible();
  await expect(
    window.getByRole("button", { name: "Connect Gmail" })
  ).toHaveCount(0);
  await window.reload();
  await expect(setup).toBeVisible();
});
