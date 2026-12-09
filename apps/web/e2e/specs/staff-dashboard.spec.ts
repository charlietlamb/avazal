import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test as base, expect, type Page } from "@playwright/test";

const staffOrigin = "https://admin.avazal.com";
const googleOrigin = "https://accounts.google.com";
const opaqueId = /^[a-f0-9]{16}$/;
const fixture = fileURLToPath(
  new URL("../../../server/tests/staff/browser-fixture.ts", import.meta.url)
);
const run = promisify(execFile);
type Scenario = "allowed" | "denied" | "unavailable";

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
            ![staffOrigin, googleOrigin].includes(new URL(request.url).origin)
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
  await expect(
    page.getByRole("heading", { name: "Staff sign-in" })
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
};

const signIn = async (page: Page, destination: "/" | "/?denied" = "/") => {
  const callbackResponse = page
    .waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return url.origin === staffOrigin && url.pathname === "/staff/callback";
    })
    .catch(() => undefined);
  const [response] = await Promise.all([
    page.waitForResponse(
      (candidate) =>
        candidate.url() === `${staffOrigin}/staff/sign-in` &&
        candidate.request().method() === "POST"
    ),
    page.getByRole("button", { name: "Continue with Google" }).click(),
  ]);
  expect(response.status()).toBe(303);
  const callback = await callbackResponse;
  expect(callback?.status()).toBe(303);
  expect(await callback?.headerValue("location")).toBe(destination);
};

test("staff signs in, browses aggregate data and signs out", async ({
  connectStaff,
  context,
  page,
}, info) => {
  await connectStaff("allowed");
  await openSignIn(page);
  await signIn(page);

  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  const table = page.getByRole("table", { name: "Workspaces" });
  for (const name of [
    "Shared Inbox items created",
    "New shared Inbox items currently marked done",
    "Recorded successful trigger sends to recording channels",
  ]) {
    await expect(table.getByRole("columnheader", { name })).toBeVisible();
  }
  const rows = table.getByRole("rowheader");
  await expect(rows).toHaveCount(8);
  const firstId = await rows.first().innerText();
  expect(firstId).toMatch(opaqueId);
  await expect(page.locator("body")).not.toContainText(
    "synthetic-private-workspace"
  );
  await expect(page.locator("body")).not.toContainText("synthetic@avazal.com");
  await expect(table.getByText("Unavailable").first()).toBeVisible();
  await expect(
    table.getByRole("cell", { name: "0", exact: true }).first()
  ).toBeVisible();

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({
      animations: "disabled",
      fullPage: true,
      path: info.outputPath(`staff-${colorScheme}.png`),
    });
  }

  const next = page.getByRole("link", { name: "Next page" });
  expect(await next.getAttribute("href")).not.toContain(
    "synthetic-private-workspace"
  );
  await next.click();
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).not.toHaveText(firstId);
  await page.getByRole("link", { name: "First page" }).click();
  await expect(rows.first()).toHaveText(firstId);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Staff sign-in" })
  ).toBeVisible();
  await expect(table).toHaveCount(0);
  expect(await context.cookies(staffOrigin)).toHaveLength(0);
  await openSignIn(page);
});

test("a verified Google identity outside the staff allowlist is denied", async ({
  connectStaff,
  context,
  page,
}) => {
  await connectStaff("denied");
  await openSignIn(page);
  await signIn(page, "/?denied");
  await expect(page.getByRole("alert")).toHaveText(
    "Staff access was not granted."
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
