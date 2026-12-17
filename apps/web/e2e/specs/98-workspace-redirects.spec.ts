import { expect, type Page, test } from "@playwright/test";
import { signInWithTestOrg, toasts } from "../support";

const MOVED: readonly (readonly [string, string])[] = [
  ["/chat", "/w/chat"],
  ["/inbox/?open=ask_old", "/w/chat"],
  ["/inbox?tab=all&thread=t1", "/w/inbox?tab=all&thread=t1"],
  ["/agents?run=arun_1", "/w/agents?run=arun_1"],
  ["/calendar", "/w/calendar"],
  ["/files", "/w/files"],
  ["/welcome", "/w/welcome"],
  ["/settings/notifications?x=1", "/w/settings/notifications?x=1"],
  ["/settings/slack/", "/w/settings/slack/"],
  ["/accept-invite/inv_1", "/w/accept-invite/inv_1"],
  ["/chws_acme/v/canvas_F1", "/w/chws_acme/v/canvas_F1"],
  ["/w/v/canvas_F1", "/w/w/v/canvas_F1"],
  ["/?thread=t1", "/w?thread=t1"],
  ["/?compose=new", "/w?compose=new"],
];

const KEPT = [
  "/",
  "/?error=state_mismatch",
  "/?error=state_mismatch&thread=t1",
  "/w",
  "/w/chat",
  "/settings",
  "/settings/general",
  "/settings/members",
  "/settings/profile",
  "/settings/sessions",
  "/settings/api-keys",
  "/settings/general/",
  "/settings/people",
  "/settings/data",
  "/api/auth/get-session",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/mcp",
  "/.well-known/oauth-authorization-server/api/auth",
  "/oauth",
  "/oauth/ledger",
  "/api/ledger/auth/oauth2/authorize",
  "/.well-known/oauth-authorization-server/api/ledger/auth",
  "/o/tsk_1",
  "/share/abc",
  "/desktop/sign-in",
  "/about",
];

const AT_ROOT = /\/$/;
const AT_NOTIFICATIONS = /\/w\/settings\/notifications$/;

test.use({ storageState: { cookies: [], origins: [] } });

test("old Workspace paths 308 to /w with the query kept", async ({
  request,
}) => {
  for (const [from, to] of MOVED) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(308);
    expect(new URL(response.headers().location ?? "").pathname, from).toBe(
      new URL(to, "http://x").pathname
    );
    expect(new URL(response.headers().location ?? "").search, from).toBe(
      new URL(to, "http://x").search
    );
  }
});

test("auth, discovery, shares, dashboard settings and /w are never redirected", async ({
  request,
}) => {
  for (const path of KEPT) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).not.toBe(308);
  }
  const mcp = await request.post("/workspace/mcp", {
    maxRedirects: 0,
    data: {},
  });
  expect(mcp.status()).not.toBe(308);
});

test("a signed-out visitor sees the landing page at / and sign-in at /w", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(AT_ROOT);
  await page.goto("/w/chat");
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible({
    timeout: 30_000,
  });
});

test("an old link opens the Workspace under /w once signed in", async ({
  page,
}) => {
  await signInWithTestOrg(page);
  await page.goto("/settings/notifications");
  await expect(page).toHaveURL(AT_NOTIFICATIONS);
});

test("an old link keeps its query and hash on the way to /w", async ({
  page,
}) => {
  await signInWithTestOrg(page);
  await page.goto("/agents?run=arun_1");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/w/agents" && url.searchParams.get("run") === "arun_1"
  );
  await page.goto("/calendar#day");
  await expect(page).toHaveURL(
    (url) => url.pathname === "/w/calendar" && url.hash === "#day"
  );
});

const showsSignInError = (page: Page) =>
  expect(
    toasts(page).filter({ hasText: "Google sign-in didn't finish" })
  ).toBeVisible();

const settlesAt = (page: Page, pathname: string, search: string, hash = "") =>
  expect(page).toHaveURL(
    (url) =>
      url.pathname === pathname && url.search === search && url.hash === hash
  );

for (const signedIn of [false, true]) {
  test.describe(signedIn ? "signed in" : "signed out", () => {
    test.beforeEach(async ({ page }) => {
      if (signedIn) {
        await signInWithTestOrg(page);
      }
    });

    test("a sign-in error at / shows, then only the error param is dropped", async ({
      page,
    }) => {
      await page.goto("/?error=state_mismatch&thread=t1#day");
      await showsSignInError(page);
      await settlesAt(page, "/w", "?thread=t1", "#day");
    });

    test("a sign-in error with no other state settles on the right home", async ({
      page,
    }) => {
      await page.goto("/?error=state_mismatch");
      await showsSignInError(page);
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === (signedIn ? "/w/chat" : "/") &&
          !url.searchParams.has("error")
      );
    });

    test("an old settings link keeps its query and hash", async ({ page }) => {
      await page.goto("/settings/notifications?x=1#day");
      await settlesAt(page, "/w/settings/notifications", "?x=1", "#day");
    });
  });
}
