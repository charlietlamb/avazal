import { expect, type Locator } from "@playwright/test";
import { test } from "../design-test";

const INVESTIGATION_THREAD = /Investigation thread/;
const PRICING_GUIDE = /Usage pricing guide/;
const YOUTUBE_PREVIEW = /How the best teams run usage-based pricing/;
const MESSAGE_PARAM = /message=/;
const INVESTIGATION_MESSAGE_ID = "1792310500.000100";

const cursorAt = (locator: Locator) =>
  locator.evaluate((node) => getComputedStyle(node).cursor);

for (const theme of ["light", "dark"] as const) {
  test(`branded links and shared preview · ${theme}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1440, height: 1350 });
    await page.emulateMedia({ colorScheme: theme });
    await page.route("**/v1/refs/resolve", (route) =>
      route.fulfill({ json: {} })
    );
    await page.goto(
      "/dev/chat?conversation=chcv_c0types&state=design&ambient=quoted"
    );
    const share = page
      .getByRole("article")
      .filter({ hasText: "Good talk on usage pricing" });
    await expect(page.getByRole("article").first()).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("article").last().hover();
    await expect(async () => {
      if ((await share.count()) === 0) {
        await page.mouse.wheel(0, -600);
      }
      await expect(share).toBeVisible({ timeout: 250 });
    }).toPass({ timeout: 20_000 });
    await share.scrollIntoViewIfNeeded();
    await expect(share).not.toContainText("slack.com/archives");
    await expect(share).not.toContainText("<@U0CHARLIE>");
    const card = share.locator("[data-message-share]").first();
    const open = card.getByRole("link", { name: "Go to message" });
    await expect(open).toHaveCount(1);
    await expect(card).toContainText("design");
    await expect(share).toContainText("@Charlie");
    expect(await cursorAt(card.getByText("pricing page"))).toBe("pointer");
    await card.screenshot({ path: info.outputPath(`share-card-${theme}.png`) });
    await page.screenshot({ path: info.outputPath(`share-${theme}.png`) });
    await expect(share.locator("[data-message-share]")).toHaveCount(2);
    await expect(
      share.getByRole("link", { name: INVESTIGATION_THREAD })
    ).toHaveAttribute(
      "href",
      "https://autumn.slack.com/archives/C0DESIGN/p1792310500000100"
    );
    await expect(
      share.getByRole("link", { name: PRICING_GUIDE })
    ).toHaveAttribute("href", "https://example.com/pricing");
    const investigation = share.locator("[data-message-share]").filter({
      has: page.getByText("🔍 AI investigation", { exact: true }),
    });
    await expect(investigation).toBeVisible();
    await expect(
      share.getByRole("link", {
        name: YOUTUBE_PREVIEW,
      })
    ).toBeVisible();
    await expect(share.locator("[data-ambient-pill]")).toHaveCount(0);
    await share.screenshot({ path: info.outputPath(`quote-row-${theme}.png`) });
    const target = page.locator(
      `[data-linked-message] [data-message="${INVESTIGATION_MESSAGE_ID}"]`
    );
    await expect(target).toHaveCount(0);
    await investigation.getByRole("link", { name: "Go to message" }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get("conversation") === "chcv_c0design" &&
        url.searchParams.get("message") ===
          JSON.stringify(INVESTIGATION_MESSAGE_ID)
    );
    await expect(target).toContainText("🔍 AI investigation");
    await expect(target).toBeInViewport();
    await target.screenshot({
      path: info.outputPath(`share-jump-${theme}.png`),
      mask: [target.locator("code")],
      maskColor: "#777777",
    });
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`a linked historical message is centered without a navigation banner · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    const first = page.locator("[data-message]").first();
    await expect(first).toBeAttached();
    const id = await first.getAttribute("data-message");
    await page.goto(
      `/dev/chat?conversation=chcv_c0types&state=design&message=${id}`
    );
    const target = page.locator("[data-linked-message]");
    await expect(target).toHaveAttribute("data-message", id ?? "");
    await expect(target).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`linked-${theme}.png`) });
    await expect(page.getByText("Viewing a linked message")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Back to latest messages" })
    ).toHaveCount(0);
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    await expect(page).not.toHaveURL(MESSAGE_PARAM);
    await expect(page.locator("[data-linked-message]")).toHaveCount(0);
  });
}

const LIST_PANEL = /panel=list%3AF0LAUNCHLIST/;
const LIST_ITEM = /item=F0LAUNCHLIST%3ARec/;
const CANVAS_PANEL = /panel=canvas%3AF0PILOTPLAN/;
const PROFILE = /profile=U0MAYA/;

for (const theme of ["light", "dark"] as const) {
  test(`internal Slack links render as Avazal pills · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    const row = page.getByRole("article").filter({ hasText: "Tracking it in" });
    await expect(page.getByRole("article").first()).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("article").last().hover();
    await expect(async () => {
      if ((await row.count()) === 0) {
        await page.mouse.wheel(0, -600);
      }
      await expect(row).toBeVisible({ timeout: 250 });
    }).toPass({ timeout: 20_000 });
    await row.scrollIntoViewIfNeeded();
    await expect(row).not.toContainText("slack.com");
    const lists = row.locator('a[data-object="List"]');
    await expect(lists).toHaveCount(2);
    await expect(lists.first()).toHaveText("Q4 launch tracker");
    await expect(lists.first()).toHaveAttribute("href", LIST_PANEL);
    await expect(lists.nth(1)).toContainText("Item");
    await expect(lists.nth(1)).toHaveAttribute("href", LIST_ITEM);
    const canvas = row.locator('a[data-object="File"]');
    await expect(canvas).toHaveText("Northwind pilot plan");
    await expect(canvas).toHaveAttribute("href", CANVAS_PANEL);
    const profile = row.locator('a[data-object="Person"]');
    await expect(profile).toHaveText("Maya Chen");
    await expect(profile).toHaveAttribute("href", PROFILE);
    const unknown = row.locator('a[data-object="external"]');
    await expect(unknown).toHaveText("Slack list item", { timeout: 20_000 });
    await expect(unknown).toHaveAttribute(
      "href",
      "https://autumn.slack.com/lists/T0AUTUMN/F0ARCHIVED?record_id=Rec0GONE"
    );
    await page.screenshot({
      path: info.outputPath(`slack-links-${theme}.png`),
    });
    await lists.first().click();
    await expect(page).toHaveURL(LIST_PANEL);
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`a share from a private conversation shows its file inside the card · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    const row = page
      .getByRole("article")
      .filter({ hasText: "Can you take a look at this one?" });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const card = row.locator("[data-message-share]");
    await expect(card).toContainText("Hyden Polikoff");
    await expect(card).toContainText("a private conversation");
    await expect(card).toContainText("endpoint-500.png");
    await expect(
      row.getByRole("button", { name: "Open endpoint-500.png" })
    ).toHaveCount(1);
    await expect(
      card.getByRole("button", { name: "Open endpoint-500.png" })
    ).toHaveCount(1);
    expect(await cursorAt(card.getByText("Messing around"))).toBe("default");
    await row.hover();
    await card.screenshot({
      path: info.outputPath(`private-share-${theme}.png`),
    });
    await page.screenshot({
      path: info.outputPath(`private-share-page-${theme}.png`),
    });
  });
}
