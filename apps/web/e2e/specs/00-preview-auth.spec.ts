import { expect, test } from "@playwright/test";

test.skip(process.env.AVAZAL_PREVIEW !== "true", "Dedicated preview mode only");
test.use({ storageState: { cookies: [], origins: [] } });

test("a fresh browser opens the test workspace without signing in", async ({
  page,
  context,
}) => {
  await page.goto("/?tab=needs_reply");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByRole("button", { name: "Use test org" })).toHaveCount(
    0
  );
  await expect(page.locator("[data-thread]").first()).toBeVisible();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("tab") === "needs_reply"
  );

  const before = await context.cookies();
  await page.reload();
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
  const after = await context.cookies();
  const session = before.find((cookie) =>
    cookie.name.endsWith(".session_token")
  );
  expect(session).toBeDefined();
  expect(after.find((cookie) => cookie.name === session?.name)?.value).toBe(
    session?.value
  );

  await context.clearCookies();
  await page.goto("/?tab=needs_reply");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
  await expect(page.locator("[data-thread]").first()).toBeVisible();
});
