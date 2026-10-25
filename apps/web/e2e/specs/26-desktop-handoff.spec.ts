import { expect, test } from "@playwright/test";

const OPEN_CHAT = "com.avazal.desktop://open?path=%2Fchat";

test.use({
  javaScriptEnabled: false,
  storageState: { cookies: [], origins: [] },
});

test("the return page arrives as HTML that opens the app before any bundle runs", async ({
  page,
}) => {
  const response = await page.request.get("/desktop/return?next=%2Fchat");
  const html = await response.text();
  expect(response.status()).toBe(200);
  expect(html).toContain(">Opening Avazal</h1>");
  expect(html).toContain(`href="${OPEN_CHAT}"`);
  expect(html).toContain(
    `<script>window.location.replace("${OPEN_CHAT}")</script>`
  );
});

test("the return page paints its frame without JavaScript", async ({
  page,
}) => {
  await page.goto("/desktop/return?next=%2Fchat");
  await expect(
    page.getByRole("heading", { name: "Opening Avazal" })
  ).toBeVisible();
  await expect(
    page.getByText("You can close this tab once Avazal opens.")
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Avazal" })).toHaveAttribute(
    "href",
    OPEN_CHAT
  );
});

test("a failed return explains itself and never opens the app", async ({
  page,
}) => {
  const html = await (
    await page.request.get("/desktop/return?next=%2Fchat&error=denied")
  ).text();
  expect(html).toContain(">Sign-in did not finish</h1>");
  expect(html).not.toContain("window.location.replace");
});

test("the browser sign-in page paints its frame without JavaScript", async ({
  page,
}) => {
  await page.goto(
    "/desktop/sign-in?client_id=avazal&state=s&code_challenge=c&code_challenge_method=S256"
  );
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();
});
