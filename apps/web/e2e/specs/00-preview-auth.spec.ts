import { expect, test } from "@playwright/test";

test.skip(process.env.AVAZAL_PREVIEW !== "true", "Dedicated preview mode only");
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

test("a fresh browser opens the test workspace without signing in", async ({
  page,
  context,
}) => {
  await page.goto("/w?tab=needs_reply");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("button", { name: "Use test org" })).toHaveCount(
    0
  );
  await expect(page.locator("[data-thread]").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("tab") === "needs_reply"
  );

  const before = await context.cookies();
  await page.reload();
  await expect(page.locator("[data-design=sidebar]")).toBeVisible({
    timeout: 30_000,
  });
  const after = await context.cookies();
  const session = before.find((cookie) =>
    cookie.name.endsWith(".session_token")
  );
  expect(session).toBeDefined();
  expect(after.find((cookie) => cookie.name === session?.name)?.value).toBe(
    session?.value
  );

  const sessionResponse = await page.request.get("/api/auth/get-session");
  const current = await sessionResponse.json();
  const localOrigin = new URL(page.url());
  localOrigin.hostname = "localhost";
  const update = await page.request.post("/api/auth/update-user", {
    headers: { origin: localOrigin.origin },
    data: { name: current.user.name },
  });
  expect(update.status()).toBe(200);
  const rejected = await page.request.post("/api/auth/update-user", {
    headers: { origin: "https://untrusted.example" },
    data: { name: current.user.name },
  });
  expect(rejected.status()).toBe(403);

  await context.clearCookies();
  await page.goto("/w?tab=needs_reply");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator("[data-thread]").first()).toBeVisible({
    timeout: 30_000,
  });
});
