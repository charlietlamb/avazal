import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { type Desktop, launchDesktop } from "../desktop";

const DEMO_NAME = "Avazal Demo";
const TEST_ORG_EMAIL = "charlie@avazal.test";

let desktop: Desktop;
let userData: string;

const signedInEmail = (window: Page) =>
  window.evaluate(async () => {
    const response = await fetch("/api/auth/get-session");
    const session = (await response.json()) as {
      user?: { email?: string };
    } | null;
    return session?.user?.email ?? null;
  });

test.beforeEach(async () => {
  userData = mkdtempSync(join(tmpdir(), "avazal-demo-"));
  desktop = await launchDesktop(userData, undefined, {
    AVAZAL_APP_NAME: DEMO_NAME,
    AVAZAL_TEST_ORG_SIGN_IN: "1",
  });
});

test.afterEach(async () => {
  await desktop.app.close();
});

test("a demo instance opens signed in as the test org in its own data dir", async () => {
  const { app, window } = desktop;
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  expect(await signedInEmail(window)).toBe(TEST_ORG_EMAIL);
  expect(
    await app.evaluate(({ app: electronApp }) => ({
      name: electronApp.getName(),
      userData: electronApp.getPath("userData"),
    }))
  ).toEqual({ name: DEMO_NAME, userData });
});

test("a signed-out demo instance signs back in as the test org from the sign-in button", async () => {
  const { window } = desktop;
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  const signedOut = await window.evaluate(async () => {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return response.ok;
  });
  expect(signedOut).toBe(true);
  expect(await signedInEmail(window)).toBeNull();
  await window.reload();
  await window.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  expect(await signedInEmail(window)).toBe(TEST_ORG_EMAIL);
});
