import { expect, type Page, test } from "@playwright/test";

const CRASHED = "Something went wrong";
const OPEN_PARAM = /open=/;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the live Ledger API behind VITE_LEDGER_API_URL=/api/ledger"
);

const countCalls = (page: Page, operation: string) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(`/api/ledger/v1/${operation}`)) {
      calls.push(request.url());
    }
  });
  return calls;
};

const expectNoCrash = async (page: Page) => {
  await expect(page.getByText(CRASHED)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Inbox" })).toBeVisible();
};

for (const scheme of ["light", "dark"] as const) {
  test(`a bad chain id stays in the dashboard (${scheme})`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    const calls = countCalls(page, "work.get");
    await page.goto("/chains/garbage");
    await expect(
      page.getByRole("heading", { name: "This chain isn’t available" })
    ).toBeVisible();
    await expectNoCrash(page);
    await page.screenshot({ path: info.outputPath(`chain-${scheme}.png`) });
    expect(calls).toHaveLength(1);
  });
}

test("a bad event id stays in the dashboard", async ({ page }) => {
  const calls = countCalls(page, "events.get");
  await page.goto("/events/garbage");
  await expect(
    page.getByRole("heading", { name: "This event isn’t available" })
  ).toBeVisible();
  await expectNoCrash(page);
  expect(calls).toHaveLength(1);
});

test("a bad open event keeps the Log and closes cleanly", async ({
  page,
}, info) => {
  await page.goto("/?open=garbage");
  const pane = page.getByRole("complementary", { name: "Event" });
  await expect(pane.getByText("This event isn’t available")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("log-open-garbage.png") });
  await pane.getByRole("button", { name: "Close" }).click();
  await expect(page).not.toHaveURL(OPEN_PARAM);
  await expect(pane).toHaveCount(0);
});

test("a failing open event offers a retry that recovers", async ({
  page,
}, info) => {
  await page.route("**/api/ledger/v1/events.get", (route) =>
    route.fulfill({ status: 500, body: "{}" })
  );
  await page.goto("/?open=evt_down");
  const pane = page.getByRole("complementary", { name: "Event" });
  await expect(pane.getByText("Couldn’t load this event")).toBeVisible({
    timeout: 30_000,
  });
  await page.screenshot({ path: info.outputPath("log-open-failed.png") });
  await page.unroute("**/api/ledger/v1/events.get");
  await pane.getByRole("button", { name: "Try again" }).click();
  await expect(pane.getByText("This event isn’t available")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible();
});

test("a bad open inbox item answers at once", async ({ page }) => {
  const calls = countCalls(page, "inbox.get");
  await page.goto("/inbox?open=garbage");
  await expect(page.getByText("This item isn’t available")).toBeVisible();
  await expectNoCrash(page);
  expect(calls).toHaveLength(1);
});

test("tampered Log filters fall back to defaults", async ({ page }) => {
  await page.goto("/?range=nonsense&view=zzz&sources=%5B%22nope%22%5D");
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible();
  await expectNoCrash(page);
  await expect(page.getByRole("button", { name: "This week" })).toBeVisible();
});

test("a numeric Log search survives a reload", async ({ page }) => {
  const searched = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/ledger/v1/events.search") &&
      request.postDataJSON()?.query === "123"
  );
  await page.goto("/?q=123");
  await expect(page.getByRole("searchbox")).toHaveValue("123");
  await searched;
  await expectNoCrash(page);
});
