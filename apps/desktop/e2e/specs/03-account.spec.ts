import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";

const SIGN_IN = { name: "Sign in with Google" };

test("the session survives a relaunch and sign-out ends it", async ({
  browser,
}) => {
  const userData = mkdtempSync(join(tmpdir(), "avazal-desktop-"));
  const first = await launchDesktop(userData);
  await signInDesktop(first, browser);
  await first.app.close();

  const second = await launchDesktop(userData);
  await expect(
    second.window.locator("[data-design=chat-sidebar]")
  ).toBeVisible();
  await second.window
    .getByRole("button", { name: "Account and status" })
    .click();
  await second.window.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(second.window.getByRole("button", SIGN_IN)).toBeVisible();
  const stream = await second.window.evaluate(async () =>
    (await fetch("/api/auth/get-session")).json()
  );
  expect(stream).toBeNull();
  await second.app.close();

  const third = await launchDesktop(userData);
  await expect(third.window.getByRole("button", SIGN_IN)).toBeVisible();
  await third.app.close();
});
