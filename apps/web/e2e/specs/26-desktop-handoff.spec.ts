import {
  DESKTOP_SCHEME,
  DEV_DESKTOP_SCHEME,
} from "@avazal/schema/desktop/bridge";
import { expect, test } from "@playwright/test";

const scheme =
  process.env.E2E_WEB_MODE === "production"
    ? DESKTOP_SCHEME
    : DEV_DESKTOP_SCHEME;
const OPEN_CHAT = `${scheme}://open?path=%2Fchat`;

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
  expect(html).toContain(">Opening Avazal.</h1>");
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
  expect(html).toContain(">Sign-in did not finish.</h1>");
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

test.describe("Google sign-in handoff", () => {
  test.use({ javaScriptEnabled: true });

  test("a new sign-in asks Google to return directly to the desktop handoff", async ({
    page,
  }) => {
    await page.route("**/api/auth/sign-in/social?*", (route) =>
      route.fulfill({ json: { redirect: true, url: "/desktop/return" } })
    );
    const request = page.waitForRequest("**/api/auth/sign-in/social?*");
    await page.goto(
      "/desktop/sign-in?client_id=electron&state=s&code_challenge=c&code_challenge_method=S256&flow=addAccount"
    );
    const signIn = await request;
    expect(signIn.postDataJSON()).toEqual({
      provider: "google",
      callbackURL: "/desktop/return",
      errorCallbackURL: "/desktop/return",
    });
    const query = new URL(signIn.url()).searchParams;
    expect(Object.fromEntries(query)).toEqual({
      client_id: "electron",
      code_challenge: "c",
      code_challenge_method: "S256",
      state: "s",
    });
    await expect(
      page.getByRole("heading", { name: "Opening Avazal" })
    ).toBeVisible();
  });

  test("an already-issued connect callback hands off without linking Gmail", async ({
    context,
    page,
    baseURL,
  }) => {
    const authRequests: string[] = [];
    await page.route("**/api/auth/**", async (route) => {
      authRequests.push(new URL(route.request().url()).pathname);
      await route.abort();
    });
    await context.addCookies([
      { name: "avazal.electron", value: "synthetic-handoff", url: baseURL },
    ]);
    await page.goto("/desktop/connect");
    await expect(
      page.getByRole("heading", { name: "Opening Avazal" })
    ).toBeVisible();
    await expect
      .poll(async () => (await context.cookies()).map(({ name }) => name))
      .not.toContain("avazal.electron");
    expect(authRequests).toEqual([]);
  });
});
