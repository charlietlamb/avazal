import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test as base, expect, type Page } from "@playwright/test";

const staffOrigin = "https://admin.avazal.com";
const appOrigin = "https://www.avazal.com";
const appSignIn = `${appOrigin}/api/staff/sign-in`;
const googleSignIn = "https://accounts.google.com/o/oauth2/v2/auth";
const googleCallback = `${appOrigin}/api/auth/callback/google`;
const opaqueId = /^[a-f0-9]{16}$/;
const fixture = fileURLToPath(
  new URL("../../../server/tests/staff/browser-fixture.ts", import.meta.url)
);
const run = promisify(execFile);
type Scenario = "available" | "unavailable";

const test = base.extend<{
  connectStaff: (scenario: Scenario) => Promise<void>;
}>({
  connectStaff: async ({ context, page }, use) => {
    const session = await context.newCDPSession(page);
    const pending = new Set<Promise<unknown>>();
    let failure: unknown;

    await use(async (scenario) => {
      session.on("Fetch.requestPaused", ({ request, requestId }) => {
        const respond = async () => {
          if (
            new URL(request.url).origin !== staffOrigin &&
            ![appSignIn, googleSignIn, googleCallback].includes(request.url)
          ) {
            await session.send("Fetch.failRequest", {
              requestId,
              errorReason: "BlockedByClient",
            });
            return;
          }
          const { stdout } = await run("bun", [
            "--no-env-file",
            fixture,
            JSON.stringify({ ...request, scenario }),
          ]);
          await session.send("Fetch.fulfillRequest", {
            requestId,
            ...JSON.parse(stdout),
          });
        };
        const task = respond()
          .catch((error: unknown) => {
            failure ??= error;
            return session
              .send("Fetch.failRequest", { requestId, errorReason: "Failed" })
              .catch(() => undefined);
          })
          .finally(() => pending.delete(task));
        pending.add(task);
      });
      await session.send("Fetch.enable");
    });
    await Promise.all(pending);
    await session.detach();
    if (failure !== undefined) {
      throw failure;
    }
  },
});

test.beforeAll(async () => {
  await run("bun", ["run", "build"], {
    cwd: fileURLToPath(new URL("../../../admin/", import.meta.url)),
  });
});

test.use({
  baseURL: staffOrigin,
  launchOptions: {
    args: ["--host-resolver-rules=MAP * ~NOTFOUND"],
  },
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});

const openSignIn = async (page: Page) => {
  const response = await page.goto("/");
  expect(response?.headers()["cache-control"]).toBe("no-store");
  await expect(page).toHaveURL(appSignIn);
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
};

const signIn = async (page: Page) => {
  const [start, provider, callback] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === appSignIn && response.request().method() === "POST"
    ),
    page.waitForRequest(googleSignIn),
    page.waitForResponse(googleCallback),
    page.getByRole("button", { name: "Sign in with Google" }).click(),
  ]);
  expect(start.status()).toBe(200);
  expect(provider.isNavigationRequest()).toBe(true);
  expect(provider.redirectedFrom()).toBeNull();
  expect(callback.status()).toBe(303);
};

const screenshotThemes = async (
  page: Page,
  outputPath: (name: string) => string,
  state: string
) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveJSProperty(
      "className",
      colorScheme === "dark" ? "dark" : ""
    );
    await expect(page.locator("body")).not.toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)"
    );
    await page.screenshot({
      animations: "disabled",
      fullPage: true,
      path: outputPath(`${state}-${colorScheme}.png`),
    });
  }
};

test("staff signs in, browses aggregate data and signs out", async ({
  connectStaff,
  context,
  page,
}, info) => {
  await connectStaff("available");
  await openSignIn(page);
  await signIn(page);

  await expect(
    page.getByRole("heading", { name: "Usage overview" })
  ).toBeVisible();
  const table = page.getByRole("table", { name: "Organizations" });
  await expect(
    table.getByRole("columnheader", { name: "Captured messages" })
  ).toBeVisible();
  const organizations = table.getByRole("link");
  await expect(organizations).toHaveCount(8);
  const firstId = await organizations.first().innerText();
  expect(firstId).toMatch(opaqueId);
  await expect(page.locator("body")).not.toContainText(
    "synthetic-private-workspace"
  );
  await expect(page.locator("body")).not.toContainText("synthetic@avazal.com");
  await expect(
    table.getByRole("cell", { name: "0", exact: true }).first()
  ).toBeVisible();

  await screenshotThemes(page, (name) => info.outputPath(name), "staff");

  const next = page.getByRole("link", { name: "Next page" });
  expect(await next.getAttribute("href")).not.toContain(
    "synthetic-private-workspace"
  );
  await next.click();
  await expect(organizations).toHaveCount(3);
  const org = organizations.first();
  const orgId = await org.innerText();
  expect(orgId).not.toBe(firstId);
  const pageUrl = page.url();
  await org.click();
  await expect(
    page.getByRole("heading", { name: `Organization ${orgId}` })
  ).toBeVisible();
  for (const name of [
    "Shared Inbox items created",
    "New shared Inbox items currently marked done",
    "Successful trigger sends to recording channels",
    "Unavailable",
  ]) {
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
  await screenshotThemes(page, (name) => info.outputPath(name), "organization");
  await page.getByRole("link", { name: "All organizations" }).click();
  await expect(page).toHaveURL(pageUrl);
  await page.getByRole("link", { name: "First page" }).click();
  await expect(organizations.first()).toHaveText(firstId);
  expect((await page.goto("/?org=0000000000000000"))?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Organization not found" })
  ).toBeVisible();
  await expect(table).toHaveCount(0);
  await page.goto("/");

  await context.clearCookies({ name: "__Host-test-app" });
  await Promise.all([
    page.waitForURL(appSignIn),
    page.getByRole("button", { name: "Sign out" }).click(),
  ]);
  await expect(table).toHaveCount(0);
  expect(await context.cookies(staffOrigin)).toHaveLength(0);
  await openSignIn(page);
});

test("a signed-in lookalike domain is denied without dashboard data", async ({
  connectStaff,
  context,
  page,
}) => {
  await connectStaff("available");
  await context.addCookies([
    { url: appOrigin, name: "__Host-test-app", value: "denied", secure: true },
  ]);
  const response = await page.goto("/");
  expect(response?.status()).toBe(403);
  expect(response?.headers()["content-type"]).toBe("text/plain; charset=utf-8");
  await expect(page.locator("body")).toHaveText(
    "A verified avazal.com email is required."
  );
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await context.cookies(staffOrigin)).toHaveLength(0);
});

test("a signed-in staff member sees the unavailable state instead of partial data", async ({
  connectStaff,
  page,
}) => {
  await connectStaff("unavailable");
  await openSignIn(page);
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "Dashboard unavailable" })
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});
