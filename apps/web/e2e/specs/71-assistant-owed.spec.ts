import { expect, type Page, type Route, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const SHOTS = process.env.OWED_SHOTS;
const THEMES = ["dark", "light"] as const;
const CONVERSATION = /conversation=([^&]+)/;
const OWED = /\/v1\/assistant\/owed(\?.*)?$/;
const ASK = /\/v1\/assistant\/owed\/([^/]+)\/([^/?]+)(\/claim)?$/;
const HOUR_MS = 3_600_000;
const NAV_ROW = /^(Drafts & sent|Owed|Later|Direct messages)/;
const OWED_URL = /view=owed/;
const LATER_URL = /view=later/;
const YOURS = /^Yours/;
const CUSTOMERS = /^Customers waiting/;
const IN_3_HOURS = /In 3 hours/;
const REMINDER = /Today|Tomorrow/;

interface Ask {
  readonly askedAt: string;
  readonly author: { name: string; external: boolean };
  readonly claimedBy?: { memberId: string; name: string };
  readonly conversationName: string;
  readonly group: "yours" | "customers";
  readonly preview: string;
  readonly reason: "direct" | "thread" | "customer";
  readonly ref: { source: "chat"; conversationId: string; id: string };
  readonly stage: "open" | "claimed";
  readonly urgent: boolean;
}

interface Marked {
  readonly body: { mark: string; until?: string };
  readonly id: string;
}

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const generalIds = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  await expect(page).toHaveURL(CONVERSATION);
  const latest = page.locator("article[data-message]:not([data-message=''])");
  await expect(latest.last()).toBeVisible();
  const real = (await latest.last().getAttribute("data-message")) ?? "";
  return {
    conversationId: decodeURIComponent(
      CONVERSATION.exec(page.url())?.[1] ?? ""
    ),
    ids: [real, `${real}-second`, `${real}-third`],
  };
};

const askOf = (
  conversationId: string,
  id: string,
  index: number,
  overrides: Partial<Ask>
): Ask => ({
  ref: { source: "chat", conversationId, id },
  conversationName: "general",
  author: { name: "Leo Park", external: false },
  preview: "Does the usage API take idempotency keys?",
  askedAt: new Date(Date.now() - (index + 1) * HOUR_MS).toISOString(),
  group: "yours",
  reason: "direct",
  urgent: false,
  stage: "open",
  ...overrides,
});

const fakeOwed = async (page: Page, empty = false) => {
  const { conversationId, ids } = await generalIds(page);
  const [first = "", second = "", third = ""] = ids;
  const asks: Ask[] = empty
    ? []
    : [
        askOf(conversationId, first, 0, {}),
        askOf(conversationId, second, 1, {
          author: { name: "Daniel Ortiz", external: false },
          preview: "Can you review the entitlements change before the cut?",
          reason: "thread",
        }),
        askOf(conversationId, third, 2, {
          author: { name: "Lena Fischer", external: true },
          preview: "Can exports include archived seats?",
          group: "customers",
          reason: "customer",
          claimedBy: { memberId: "mem_dana", name: "Dana Whitfield" },
          stage: "claimed",
        }),
      ];
  const marked: Marked[] = [];
  const claimed: string[] = [];
  const drop = (id: string) => {
    const index = asks.findIndex((ask) => ask.ref.id === id);
    if (index >= 0) {
      asks.splice(index, 1);
    }
  };
  await page.route(OWED, (route) => route.fulfill({ json: { items: asks } }));
  await page.route(ASK, async (route: Route) => {
    const [, , rawId = "", claim] = ASK.exec(route.request().url()) ?? [];
    const id = decodeURIComponent(rawId);
    if (claim !== undefined) {
      claimed.push(id);
      const index = asks.findIndex((ask) => ask.ref.id === id);
      const ask = asks[index];
      if (ask !== undefined) {
        asks[index] = {
          ...ask,
          claimedBy: { memberId: "mem_me", name: "You" },
          stage: "claimed",
        };
      }
      await route.fulfill({
        json: { ref: ask?.ref, stage: "claimed", working: false },
      });
      return;
    }
    const body = route.request().postDataJSON();
    marked.push({ id, body });
    if (body.mark === "snoozed") {
      await route.fetch({
        url: new URL("/v1/chat/later", route.request().url()).href,
        method: "PUT",
        headers: { "content-type": "application/json" },
        postData: JSON.stringify({
          conversationId,
          messageId: id,
          source: "assistant",
          remindAt: body.until,
        }),
      });
    }
    drop(id);
    await route.fulfill({ status: 204 });
  });
  const add = (ask: Ask) => asks.unshift(ask);
  return { add, claimed, conversationId, ids, marked };
};

const navRows = (page: Page) =>
  page
    .locator('[data-design="chat-sidebar"]')
    .getByRole("link")
    .filter({ hasText: NAV_ROW });

const owedRows = (page: Page) => page.locator('[data-design="owed-row"]');

const rowWith = (page: Page, text: string) =>
  owedRows(page).filter({ hasText: text });

const openOwed = async (page: Page) => {
  await page
    .locator('[data-design="chat-sidebar"]')
    .getByRole("link", { name: "Owed" })
    .click();
  await expect(page).toHaveURL(OWED_URL);
  await expect(page.locator('[data-design="owed"]')).toBeVisible();
};

test("OW-27: Owed sits between Drafts & sent and Later, and a reload reopens it", async ({
  page,
}) => {
  await fakeOwed(page);
  await expect(navRows(page).first()).toBeVisible();
  const labels = await navRows(page).allInnerTexts();
  expect(labels.slice(0, 3).map((label) => label.split("\n")[0])).toEqual([
    "Drafts & sent",
    "Owed",
    "Later",
  ]);
  await openOwed(page);
  await expect(owedRows(page)).toHaveCount(3);
  await page.reload();
  await expect(page).toHaveURL(OWED_URL);
  await expect(owedRows(page)).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Close Owed" })).toBeVisible();
});

test("E-02: Yours and Customers waiting, and a claimed customer ask says who has it", async ({
  page,
}) => {
  const owed = await fakeOwed(page);
  await openOwed(page);
  await expect(page.getByRole("heading", { name: YOURS })).toBeVisible();
  await expect(page.getByRole("heading", { name: CUSTOMERS })).toBeVisible();
  const customer = rowWith(page, "Lena Fischer");
  await expect(customer).toContainText("Claimed by Dana");
  await customer.hover();
  await expect(customer.getByRole("button", { name: "Claim" })).toHaveCount(0);
  const leo = rowWith(page, "Leo Park");
  await leo.hover();
  await leo.getByRole("button", { name: "Claim" }).click();
  await expect(leo).toContainText("Claimed by You");
  expect(owed.claimed).toEqual([owed.ids[0]]);
});

test("Done, Not mine and Not an ask each send their mark and remove the row", async ({
  page,
}) => {
  const owed = await fakeOwed(page);
  await openOwed(page);
  for (const [name, action] of [
    ["Leo Park", "Done"],
    ["Daniel Ortiz", "Not mine"],
    ["Lena Fischer", "Not an ask"],
  ] as const) {
    const row = rowWith(page, name);
    await row.hover();
    await row.getByRole("button", { name: action, exact: true }).click();
    await expect(row).toHaveCount(0);
  }
  await expect
    .poll(() => owed.marked.map(({ body }) => body.mark))
    .toEqual(["done", "not_mine", "not_ask"]);
  await expect(page.getByText("Nothing owed")).toBeVisible();
});

test("OW-26 E-20: Snooze moves the ask out of Owed and into Later with its reminder", async ({
  page,
}) => {
  const owed = await fakeOwed(page);
  await openOwed(page);
  const row = rowWith(page, "Leo Park");
  await row.hover();
  await row.getByRole("button", { name: "Snooze" }).click();
  await page.getByRole("menuitem", { name: IN_3_HOURS }).click();
  await expect(row).toHaveCount(0);
  await expect.poll(() => owed.marked.length).toBe(1);
  const [snoozed] = owed.marked;
  expect(snoozed?.body.mark).toBe("snoozed");
  const until = Date.parse(snoozed?.body.until ?? "");
  expect(Math.abs(until - (Date.now() + 3 * HOUR_MS))).toBeLessThan(5 * 60_000);
  await page
    .locator('[data-design="chat-sidebar"]')
    .getByRole("link", { name: "Later" })
    .click();
  await expect(page).toHaveURL(LATER_URL);
  await expect(
    page.getByRole("button", { name: REMINDER }).first()
  ).toBeVisible();
});

test("a new message refreshes Owed live, without a reload", async ({
  browser,
  page,
}) => {
  const owed = await fakeOwed(page);
  await openOwed(page);
  await expect(owedRows(page)).toHaveCount(3);
  const preview = `Can someone check the export? ${Date.now()}`;
  owed.add(
    askOf(owed.conversationId, `${owed.ids[0]}-new`, 0, {
      author: { name: "Maya Chen", external: false },
      preview,
    })
  );
  const sender = await browser.newPage({ storageState: CHAT_STATE });
  await openChat(sender);
  await sidebarLink(sender, "general").click();
  const box = composer(sender, "Message #general");
  await box.fill(preview);
  await box.press("Enter");
  await expect(rowWith(page, preview)).toBeVisible();
  await expect(page).toHaveURL(OWED_URL);
  await sender.close();
});

test("with the assistant off, ?view=owed opens the default view instead", async ({
  page,
}) => {
  await page.route("**/v1/features", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), assistant: false },
    });
  });
  let owedReads = 0;
  await page.route(OWED, (route) => {
    owedReads += 1;
    return route.fulfill({ json: { items: [] } });
  });
  await openChat(page, "/chat?view=owed");
  await expect(page.getByRole("navigation", { name: "Apps" })).toBeVisible();
  await expect(page.locator('[data-design="owed"]')).toHaveCount(0);
  await expect(
    page
      .locator('[data-design="chat-sidebar"]')
      .getByRole("link", { name: "Owed" })
  ).toHaveCount(0);
  expect(owedReads).toBe(0);
});

test("an empty Owed says new asks show up as they arrive", async ({ page }) => {
  await fakeOwed(page, true);
  await openOwed(page);
  await expect(page.getByText("Nothing owed")).toBeVisible();
  await expect(
    page.getByText("New asks show up here as they arrive.")
  ).toBeVisible();
});

for (const theme of THEMES) {
  test(`screenshot: ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set OWED_SHOTS=<dir> to capture");
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await fakeOwed(page);
    await openOwed(page);
    await expect(owedRows(page)).toHaveCount(3);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/owed-populated-${theme}.png` });
    const row = rowWith(page, "Daniel Ortiz");
    await row.hover();
    await page.screenshot({ path: `${SHOTS}/owed-hover-${theme}.png` });
    await row.getByRole("button", { name: "Snooze" }).click();
    await expect(
      page.getByRole("menuitem", { name: IN_3_HOURS })
    ).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/owed-snooze-menu-${theme}.png` });
    await page.getByRole("menuitem", { name: IN_3_HOURS }).click();
    await expect(row).toHaveCount(0);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/owed-after-snooze-${theme}.png` });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(OWED, (route) => route.fulfill({ json: { items: [] } }));
    await page.reload();
    await expect(page.getByText("Nothing owed")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/owed-empty-${theme}.png` });
  });
}
